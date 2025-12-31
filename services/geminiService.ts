import { GoogleGenAI, Type, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { AnalysisResult, GlossaryItem, PhraseItem } from "../types";

const getAIClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("Gemini API Key is missing. Please set GEMINI_API_KEY in your environment or .env file.");
  }
  return new GoogleGenAI({ apiKey });
};


// Helper to safely parse JSON for Metadata and Critique steps
const safeJsonParse = <T>(text: string | undefined, fallback: T): T => {
  if (!text) return fallback;

  // 1. Basic Cleanup
  let clean = text.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();

  // 2. Find valid start
  const firstSquare = clean.indexOf('[');
  const firstCurly = clean.indexOf('{');

  let startIdx = -1;
  let isArray = false;

  if (firstSquare !== -1 && (firstCurly === -1 || firstSquare < firstCurly)) {
    startIdx = firstSquare;
    isArray = true;
  } else if (firstCurly !== -1) {
    startIdx = firstCurly;
    isArray = false;
  } else {
    return fallback;
  }

  clean = clean.substring(startIdx);

  const tryParse = (str: string): T | null => {
    try {
      const fixed = str.replace(/,(\s*[\]}])/g, '$1');
      return JSON.parse(fixed);
    } catch (e) {
      return null;
    }
  };

  // 3. Attempt Perfect Parse
  const endChar = isArray ? ']' : '}';
  const lastEndIdx = clean.lastIndexOf(endChar);

  if (lastEndIdx !== -1) {
    const candidate = clean.substring(0, lastEndIdx + 1);
    const res = tryParse(candidate);
    if (res) return res;
  }

  // 4. Truncation Repair (Simple)
  const lastCurly = clean.lastIndexOf('}');
  if (lastCurly !== -1) {
    const truncated = clean.substring(0, lastCurly + 1);
    if (isArray) {
      const res = tryParse(truncated + ']');
      if (res) return res;
    } else {
      const res = tryParse(truncated + '}');
      if (res) return res;
    }
  }

  console.warn("JSON Parse failed even after repair attempts.");
  return fallback;
};

// NEW: Robust Text Parser for Glossary
const parseGlossaryText = (text: string): any[] => {
  if (!text) return [];

  const lines = text.split('\n');
  const items: any[] = [];

  for (const line of lines) {
    // 1. Clean line (remove markdown bullets, extra spaces)
    const cleanLine = line.replace(/^[\s*-]+/, '').trim();
    if (!cleanLine) continue;

    // 2. Split by Delimiter
    // We expect: English Term ||| Chinese Translation ||| Context
    // Fallback: Try single pipe | if double/triple missing
    let parts = cleanLine.split('|||');
    if (parts.length < 2) {
      parts = cleanLine.split('||'); // try double
    }
    if (parts.length < 2 && cleanLine.includes('|')) {
      // careful with single pipe, it might be in the text, but worth a try if desperate
      parts = cleanLine.split('|');
    }

    if (parts.length >= 2) {
      const term = parts[0].trim();
      const translation = parts[1].trim();
      const context = parts[2]?.trim() || "";

      // Basic validation: ensure term isn't too long (likely garbage) or empty
      if (term && translation && term.length < 200) {
        items.push({
          term,
          translation,
          context
        });
      }
    }
  }
  return items;
};

export const analyzeStandard = async (
  englishPdfBase64s: string[],
  chinesePdfBase64s: string[]
): Promise<AnalysisResult> => {
  try {
    const pdfParts: any[] = [];

    // Add English Files
    englishPdfBase64s.forEach((base64, index) => {
      pdfParts.push({
        inlineData: {
          mimeType: "application/pdf",
          data: base64
        }
      });
      pdfParts.push({ text: `[English Document Part ${index + 1}]` });
    });

    // Add Chinese Files
    chinesePdfBase64s.forEach((base64, index) => {
      pdfParts.push({
        inlineData: {
          mimeType: "application/pdf",
          data: base64
        }
      });
      pdfParts.push({ text: `[Chinese Document Part ${index + 1}]` });
    });

    // Safety Settings - BLOCK_NONE for technical content
    const safetySettings = [
      { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
      { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
      { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
      { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
    ];

    // --- PROMPT A: GLOSSARY EXTRACTION (Text-Based for Reliability) ---
    const getGlossaryPrompt = (retryMode = false) => `
      You are a Technical Data Miner.
      
      OBJECTIVE:
      Extract the MAXIMUM number of technical terms (200-500+) from the provided standards.
      ${retryMode ? "IMPORTANT: YOUR PREVIOUS ATTEMPT RETURNED 0 TERMS. YOU MUST EXTRACT TERMS NOW. FOCUS ON 'DEFINITIONS' SECTIONS." : ""}
      
      INSTRUCTIONS:
      1. Scan the **ENTIRE** English document (including Appendices, Tables).
      2. Identify **EVERY** technical noun, compound noun, or attribute name.
      3. Find the **EXACT** corresponding Chinese translation in the Chinese PDF.
      4. **DO NOT STOP** until you hit the output token limit.
      
      OUTPUT FORMAT (Strict Text):
      - One entry per line.
      - Use "|||" as the separator.
      - Format: English Term ||| Chinese Translation ||| Context (Section/Table)
      - Do not use JSON. Do not use Markdown code blocks. Do not number the lines.
      
      EXAMPLE OUTPUT:
      Rated voltage ||| 额定电压 ||| Section 3.1
      Creepage distance ||| 爬电距离 ||| Table 5
      Insulation resistance ||| 绝缘电阻 ||| Appendix A
    `;

    // --- PROMPT B: METADATA ANALYSIS (JSON is fine here) ---
    const metadataPrompt = `
      You are a linguistic analyst.
      
      TASK:
      1. Read the English and Chinese documents to understand the global context.
      2. Analyze the "Tone and Style" of the English standard.
      3. Extract 5-10 common "Key Phrases" or sentence structures.
      
      OUTPUT JSON Format:
      {
        "toneAndStyle": "...",
        "phrases": [ { "english": "...", "chinese": "..." } ]
      }
      RETURN ONLY RAW JSON.
    `;

    // --- EXECUTION WITH RETRY ---
    let rawGlossary: any[] = [];
    let glossaryResponseText = "";
    let attempt = 1;
    const maxAttempts = 2; // Simple retry policy

    // We can run metadata in parallel with the *first* glossary attempt
    const metadataPromise = getAIClient().models.generateContent({
      model: "gemini-3-pro-preview",
      contents: [{ role: "user", parts: [{ text: metadataPrompt }, ...pdfParts] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            toneAndStyle: { type: Type.STRING },
            phrases: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  english: { type: Type.STRING },
                  chinese: { type: Type.STRING }
                },
                required: ["english", "chinese"]
              }
            }
          }
        },
        safetySettings // Moved safetySettings inside config
      }
    });

    // Retry Loop for Glossary
    while (attempt <= maxAttempts) {
      console.log(`Starting Glossary Extraction Attempt ${attempt}...`);

      try {
        const result = await getAIClient().models.generateContent({
          model: "gemini-3-pro-preview",
          contents: [{ role: "user", parts: [{ text: getGlossaryPrompt(attempt > 1) }, ...pdfParts] }],
          config: {
            maxOutputTokens: 8192,
            temperature: attempt > 1 ? 0.7 : 0.4, // Increase temp on retry to break loops
            safetySettings
          }
        });

        glossaryResponseText = result.text || "";
        rawGlossary = parseGlossaryText(glossaryResponseText);

        if (rawGlossary.length > 0) {
          console.log(`Success! Extracted ${rawGlossary.length} terms.`);
          break;
        } else {
          console.warn(`Attempt ${attempt} returned 0 terms.`);
        }

      } catch (e) {
        console.error(`Attempt ${attempt} failed with error:`, e);
      }

      attempt++;
    }

    // Await Metadata
    const metadataResponse = await metadataPromise;
    const metadataData: any = safeJsonParse(metadataResponse.text, { toneAndStyle: "Analysis failed or incomplete.", phrases: [] });

    const phrases = Array.isArray(metadataData?.phrases) ? metadataData.phrases : [];
    const toneAndStyle = metadataData?.toneAndStyle || "Analysis info not available.";

    if (rawGlossary.length === 0) {
      console.warn("Glossary extraction returned empty list after retries.");
      return {
        toneAndStyle,
        glossary: [],
        phrases
      };
    }

    // --- STEP 2: CRITIQUE & SUGGESTION ---
    // Prepare for critique (JSON is safe here as list is structured in memory now)
    const glossaryForReview = rawGlossary.map((item: any) => ({
      term: item?.term || "",
      translation: item?.translation || ""
    }));

    // We might need to chunk this if it's too huge, but 8k tokens usually handles ~500 items for critique
    const critiquePrompt = `
    You are a Senior Technical Editor.
    
    CONTEXT:
    Domain/Tone: "${(toneAndStyle || "").substring(0, 200)}..."
    
    TASK:
    Review this extracted glossary. 
    1. If the 'translation' is standard and accurate, do nothing.
    2. If the 'translation' is incorrect, awkward, or a "false friend", provide a BETTER suggestion.
    
    INPUT:
    ${JSON.stringify(glossaryForReview)}
    
    RETURN RAW JSON ARRAY of objects with 'term' and 'suggestion'.
    `;

    const critiqueResponse = await getAIClient().models.generateContent({
      model: "gemini-3-pro-preview",
      contents: [{ role: "user", parts: [{ text: critiquePrompt }] }],
      config: {
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              suggestion: { type: Type.STRING, description: "Better translation or empty string" }
            },
            required: ["term", "suggestion"]
          }
        },
        safetySettings
      }
    });

    const critiqueList = safeJsonParse(critiqueResponse.text, [] as { term: string, suggestion: string }[]);

    let suggestionsMap = new Map<string, string>();
    if (Array.isArray(critiqueList)) {
      critiqueList.forEach(item => {
        if (item?.suggestion && item.suggestion.trim() !== "") {
          suggestionsMap.set(item.term, item.suggestion);
        }
      });
    }

    // --- MERGE ---
    const finalGlossary: GlossaryItem[] = rawGlossary.map((item: any) => ({
      term: item?.term || "Unknown",
      translation: item?.translation || "",
      context: item?.context || "",
      suggestion: suggestionsMap.get(item?.term) || ""
    }));

    return {
      toneAndStyle,
      phrases,
      glossary: finalGlossary
    };

  } catch (error) {
    console.error("Error calling Gemini API:", error);
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("Unknown error occurred while communicating with the AI service.");
  }
};

export const refineGlossary = async (
  approvedTerms: GlossaryItem[],
  pendingTerms: GlossaryItem[]
): Promise<GlossaryItem[]> => {
  try {
    const response = await getAIClient().models.generateContent({
      model: "gemini-3-pro-preview",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are an expert terminologist assisting a user in refining a bilingual glossary.
              
              CONTEXT:
              Set A (Reviewed): ${JSON.stringify(approvedTerms)}
              Set B (Pending): ${JSON.stringify(pendingTerms)}
              
              TASK:
              Review Set B. Apply the style/tone patterns from Set A.
              Update 'suggestion' in Set B if the original translation is inconsistent/incorrect.
              
              RETURN JSON ARRAY of Set B with updated suggestions.
              `
            }
          ]
        }
      ],
      config: {
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING },
              translation: { type: Type.STRING },
              suggestion: { type: Type.STRING },
              context: { type: Type.STRING }
            },
            required: ["term", "translation"]
          }
        }
      }
    });

    const refinedTerms = safeJsonParse(response.text, [] as GlossaryItem[]);

    if (!Array.isArray(refinedTerms)) {
      return pendingTerms;
    }

    return pendingTerms.map((original) => {
      const refined = refinedTerms.find((r: GlossaryItem) => r?.term === original.term);
      return refined ? { ...original, suggestion: refined.suggestion } : original;
    });

  } catch (error) {
    console.error("Error refining glossary:", error);
    throw error;
  }
};
