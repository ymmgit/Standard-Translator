
import React, { useState } from 'react';
import { AnalysisResult, GlossaryItem } from '../types';
import { Book, List, Type, Download, ArrowRight, Check, X, Edit3, ChevronLeft, ChevronRight, Wand2, Loader2, CheckCircle, FileJson, FileSpreadsheet, RotateCcw, Lock, Copy } from 'lucide-react';
import { utils, writeFile } from 'xlsx';
import { refineGlossary } from '../services/geminiService';

interface AnalysisDisplayProps {
  result: AnalysisResult;
  onUpdate: (result: AnalysisResult) => void;
  onSaveProject: () => void;
}

const ITEMS_PER_PAGE = 10;

const AnalysisDisplay: React.FC<AnalysisDisplayProps> = ({ result, onUpdate, onSaveProject }) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [isRefining, setIsRefining] = useState(false);
  const [showSummary, setShowSummary] = useState(false);

  const totalPages = Math.ceil(result.glossary.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const currentGlossarySlice = result.glossary.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const handleUseOriginal = (globalIndex: number) => {
    const newGlossary = [...result.glossary];
    const item = newGlossary[globalIndex];
    newGlossary[globalIndex] = {
      ...item,
      userCorrection: item.translation,
      isConfirmed: false 
    };
    onUpdate({ ...result, glossary: newGlossary });
  };

  const handleAcceptSuggestion = (globalIndex: number) => {
    const newGlossary = [...result.glossary];
    const item = newGlossary[globalIndex];
    if (item.suggestion) {
      newGlossary[globalIndex] = {
        ...item,
        userCorrection: item.suggestion,
        isConfirmed: false // User still needs to manually confirm after accepting
      };
    }
    onUpdate({ ...result, glossary: newGlossary });
  };

  const handleRejectSuggestion = (globalIndex: number) => {
    const newGlossary = [...result.glossary];
    const item = newGlossary[globalIndex];
    newGlossary[globalIndex] = {
      ...item,
      suggestion: undefined
    };
    onUpdate({ ...result, glossary: newGlossary });
  };

  const handleUserCorrectionChange = (globalIndex: number, value: string) => {
    const newGlossary = [...result.glossary];
    newGlossary[globalIndex] = {
      ...newGlossary[globalIndex],
      userCorrection: value
    };
    onUpdate({ ...result, glossary: newGlossary });
  };

  const handleConfirmRow = (globalIndex: number) => {
    const newGlossary = [...result.glossary];
    newGlossary[globalIndex] = {
      ...newGlossary[globalIndex],
      isConfirmed: true
    };
    onUpdate({ ...result, glossary: newGlossary });
  };

  const handleUnlockRow = (globalIndex: number) => {
    const newGlossary = [...result.glossary];
    newGlossary[globalIndex] = {
      ...newGlossary[globalIndex],
      isConfirmed: false
    };
    onUpdate({ ...result, glossary: newGlossary });
  };

  const handleRefineRemaining = async () => {
    const reviewedItems = result.glossary.slice(0, startIndex + ITEMS_PER_PAGE);
    const remainingItems = result.glossary.slice(startIndex + ITEMS_PER_PAGE);

    if (remainingItems.length === 0) return;

    setIsRefining(true);
    try {
      const refinedRemaining = await refineGlossary(reviewedItems, remainingItems);
      onUpdate({
        ...result,
        glossary: [...reviewedItems, ...refinedRemaining]
      });
      if (currentPage < totalPages) {
        setCurrentPage(prev => prev + 1);
      }
    } catch (error) {
      console.error("Failed to refine:", error);
      alert("Failed to refine suggestions. Please try again.");
    } finally {
      setIsRefining(false);
    }
  };

  const handleExport = () => {
    const wb = utils.book_new();

    // 1. Detailed Review Sheet
    const glossaryData = result.glossary.map(item => ({
      "Term (English)": item.term,
      "Translation (Original)": item.translation,
      "AI Suggestion": item.suggestion || "",
      "User Correction (Final)": item.userCorrection || "",
      "Status": item.isConfirmed ? "Confirmed" : "Review Pending",
      "Context / Notes": item.context || ""
    }));
    const wsGlossary = utils.json_to_sheet(glossaryData);
    
    wsGlossary['!cols'] = [
      { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 25 }, { wch: 15 }, { wch: 40 }
    ];
    utils.book_append_sheet(wb, wsGlossary, "Detailed Review");

    // 2. Final Clean Version Sheet (Requested)
    const finalData = result.glossary.map(item => ({
      "English Term": item.term,
      "Chinese Term": item.userCorrection || item.translation // Use correction if exists, else original
    }));
    const wsFinal = utils.json_to_sheet(finalData);
    wsFinal['!cols'] = [{ wch: 40 }, { wch: 40 }];
    utils.book_append_sheet(wb, wsFinal, "Final Version");

    // 3. Phrases Sheet
    const phraseData = result.phrases.map(item => ({
      "English Phrase": item.english,
      "Chinese Translation": item.chinese
    }));
    const wsPhrases = utils.json_to_sheet(phraseData);
    wsPhrases['!cols'] = [{ wch: 60 }, { wch: 60 }];
    utils.book_append_sheet(wb, wsPhrases, "Key Phrases");

    // 4. Tone Sheet
    const toneData = [
      { "Section": "Analysis", "Content": result.toneAndStyle }
    ];
    const wsTone = utils.json_to_sheet(toneData);
    wsTone['!cols'] = [{ wch: 15 }, { wch: 100 }];
    utils.book_append_sheet(wb, wsTone, "Tone & Style");

    const date = new Date().toISOString().split('T')[0];
    writeFile(wb, `Standard_Analysis_${date}.xlsx`);
  };

  // --- Summary View Logic ---
  if (showSummary) {
    const correctedCount = result.glossary.filter(i => i.userCorrection).length;
    const confirmedCount = result.glossary.filter(i => i.isConfirmed).length;
    const phrasesCount = result.phrases.length;

    return (
      <div className="animate-fade-in space-y-8 py-8">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center p-3 bg-emerald-100 text-emerald-600 rounded-full mb-2">
            <CheckCircle size={48} />
          </div>
          <h2 className="text-3xl font-bold text-slate-800">Review Complete!</h2>
          <p className="text-slate-600 max-w-lg mx-auto">
            Your glossary has been consolidated. You can now download the final report or save the project for future updates.
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto">
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center">
            <Book className="text-indigo-500 mb-2" size={24} />
            <span className="text-3xl font-bold text-slate-800">{result.glossary.length}</span>
            <span className="text-sm text-slate-500">Total Terms</span>
          </div>
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center">
            <CheckCircle className="text-emerald-500 mb-2" size={24} />
            <span className="text-3xl font-bold text-slate-800">{confirmedCount}</span>
            <span className="text-sm text-slate-500">Confirmed Terms</span>
          </div>
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center">
            <List className="text-blue-500 mb-2" size={24} />
            <span className="text-3xl font-bold text-slate-800">{phrasesCount}</span>
            <span className="text-sm text-slate-500">Key Phrases</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-6 pt-4">
          <button
            onClick={handleExport}
            className="flex flex-col items-center justify-center w-full sm:w-64 p-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-lg hover:shadow-xl transition-all hover:scale-105 group"
          >
            <FileSpreadsheet size={32} className="mb-2" />
            <span className="text-lg font-bold">Download Excel Report</span>
            <span className="text-xs text-emerald-100 mt-1 opacity-80 group-hover:opacity-100">Final Consolidated File</span>
          </button>
          
          <button
            onClick={onSaveProject}
            className="flex flex-col items-center justify-center w-full sm:w-64 p-6 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-lg hover:shadow-xl transition-all hover:scale-105 group"
          >
            <FileJson size={32} className="mb-2" />
            <span className="text-lg font-bold">Save Project File</span>
            <span className="text-xs text-indigo-100 mt-1 opacity-80 group-hover:opacity-100">Preserve your workspace</span>
          </button>
        </div>

        <div className="text-center pt-8">
           <button 
             onClick={() => setShowSummary(false)}
             className="text-slate-500 hover:text-slate-700 text-sm font-medium flex items-center justify-center gap-2 mx-auto transition-colors"
           >
             <RotateCcw size={14} />
             Return to Review Mode
           </button>
        </div>
      </div>
    );
  }

  // --- Standard View ---
  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-800">Analysis Results</h2>
        <div className="flex gap-2">
            <button
            onClick={handleExport}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors shadow-sm hover:shadow"
            >
            <Download size={16} />
            Export Excel
            </button>
        </div>
      </div>

      {/* Tone and Style Section */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-indigo-50/50 px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <Type className="text-indigo-600" size={20} />
          <h2 className="text-lg font-semibold text-slate-800">Tone & Style Analysis</h2>
        </div>
        <div className="p-6 text-slate-700 leading-relaxed whitespace-pre-wrap">
          {result.toneAndStyle}
        </div>
      </section>

      {/* Glossary Section */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="bg-emerald-50/50 px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Book className="text-emerald-600" size={20} />
            <h2 className="text-lg font-semibold text-slate-800">Technical Glossary</h2>
            <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">
              {result.glossary.length} terms
            </span>
          </div>
          <div className="text-sm text-slate-500">
             Page {currentPage} of {totalPages}
          </div>
        </div>

        <div className="overflow-x-auto min-h-[400px]">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-xs uppercase tracking-wider text-slate-500">
                <th className="px-4 py-4 font-semibold w-[20%]">Term (English)</th>
                <th className="px-4 py-4 font-semibold w-[20%]">Translation (Original)</th>
                <th className="px-4 py-4 font-semibold w-[25%] text-indigo-600">AI Suggestion</th>
                <th className="px-4 py-4 font-semibold w-[20%] text-emerald-600">User Correction</th>
                <th className="px-4 py-4 font-semibold w-[15%]">Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {currentGlossarySlice.map((item, localIndex) => {
                const globalIndex = startIndex + localIndex;
                const isConfirmed = item.isConfirmed;

                return (
                  <tr 
                    key={globalIndex} 
                    className={`transition-colors group ${isConfirmed ? 'bg-emerald-50/40' : 'hover:bg-slate-50/50'}`}
                  >
                    <td className="px-4 py-3 text-sm font-medium text-slate-900 align-top">
                      {item.term}
                      {isConfirmed && <CheckCircle size={14} className="inline-block ml-2 text-emerald-500" />}
                    </td>
                    
                    {/* Translation Column with Selection Button */}
                    <td className="px-4 py-3 text-sm text-slate-700 align-top">
                      <div className={`flex flex-col items-start gap-1 ${isConfirmed ? 'opacity-50' : ''}`}>
                         <span>{item.translation}</span>
                         {!isConfirmed && (
                            <button
                                onClick={() => handleUseOriginal(globalIndex)}
                                className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5 text-xs bg-white text-slate-500 hover:bg-emerald-50 hover:text-emerald-600 border border-slate-200 hover:border-emerald-200 px-2 py-1 rounded-md shadow-sm font-medium mt-1"
                                title="Use this translation"
                            >
                                <ArrowRight size={12} /> Use
                            </button>
                         )}
                      </div>
                    </td>
                    
                    {/* AI Suggestion Column */}
                    <td className="px-4 py-3 text-sm align-top">
                      {item.suggestion ? (
                        <div className={`space-y-2 ${isConfirmed ? 'opacity-50' : ''}`}>
                          <div className="flex items-start gap-2 text-indigo-700 bg-indigo-50 px-3 py-2 rounded-lg border border-indigo-100">
                            <span className="font-medium">{item.suggestion}</span>
                          </div>
                          {!isConfirmed && (
                            <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                  onClick={() => handleAcceptSuggestion(globalIndex)}
                                  className="flex items-center gap-1.5 text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 px-2 py-1 rounded-md transition-colors font-medium"
                                  title="Use this suggestion"
                                >
                                  <ArrowRight size={12} /> Use
                                </button>
                                <button
                                  onClick={() => handleRejectSuggestion(globalIndex)}
                                  className="flex items-center gap-1.5 text-xs bg-slate-50 text-slate-500 hover:bg-red-50 hover:text-red-600 border border-slate-200 hover:border-red-200 px-2 py-1 rounded-md transition-colors font-medium"
                                >
                                  <X size={14} /> Dismiss
                                </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
                      )}
                    </td>

                    {/* User Correction Column with Confirm Button */}
                    <td className="px-4 py-3 align-top">
                      <div className="flex items-start gap-2">
                        <div className="relative flex-1">
                          <input
                            type="text"
                            value={item.userCorrection || ''}
                            onChange={(e) => handleUserCorrectionChange(globalIndex, e.target.value)}
                            placeholder="Correction..."
                            disabled={!!isConfirmed}
                            className={`w-full text-sm rounded-md border px-3 py-2 shadow-sm outline-none transition-all
                              ${isConfirmed
                                ? 'bg-transparent border-transparent text-slate-800 font-semibold pl-0'
                                : item.userCorrection 
                                  ? 'border-emerald-300 bg-emerald-50/30 text-emerald-900 focus:ring-2 focus:ring-emerald-500' 
                                  : 'border-slate-200 bg-white text-slate-700 focus:ring-2 focus:ring-indigo-500'
                              }
                            `}
                          />
                          {!isConfirmed && item.userCorrection && (
                            <div className="absolute right-2 top-2.5 text-emerald-500 pointer-events-none">
                              <Edit3 size={14} />
                            </div>
                          )}
                        </div>

                        {/* Confirm / Unlock Actions */}
                        {!isConfirmed ? (
                          <button
                            onClick={() => handleConfirmRow(globalIndex)}
                            className="mt-0.5 p-2 bg-white border border-slate-200 text-slate-400 hover:text-emerald-600 hover:border-emerald-300 hover:bg-emerald-50 rounded-lg shadow-sm transition-all"
                            title="Confirm this translation"
                          >
                            <Check size={16} />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleUnlockRow(globalIndex)}
                            className="mt-0.5 p-2 text-slate-400 hover:text-indigo-600 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                            title="Edit / Unlock"
                          >
                            <Lock size={16} />
                          </button>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-sm text-slate-500 italic align-top">{item.context || '-'}</td>
                  </tr>
                );
              })}
              {result.glossary.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No terms extracted.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Iterative Control */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
           <div className="flex items-center gap-2">
              <button 
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="text-sm font-medium text-slate-700">
                Page {currentPage} of {totalPages}
              </span>
              <button 
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronRight size={18} />
              </button>
           </div>

           <div className="flex items-center gap-3">
              {/* AI Refine Button */}
              {currentPage < totalPages && (
                <button
                    onClick={handleRefineRemaining}
                    disabled={isRefining}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg hover:bg-indigo-100 shadow-sm transition-all disabled:opacity-70 disabled:cursor-not-allowed text-sm font-medium"
                    title="Use your corrections on this page to improve suggestions for all remaining pages"
                >
                    {isRefining ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Refining Remaining Terms...
                      </>
                    ) : (
                      <>
                        <Wand2 size={16} />
                        Refine Next {result.glossary.length - (startIndex + ITEMS_PER_PAGE)} Terms
                      </>
                    )}
                </button>
              )}

              {/* Finish Button - Only on last page */}
              {currentPage === totalPages && (
                 <button 
                    onClick={() => setShowSummary(true)}
                    className="flex items-center gap-2 px-6 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 shadow-md transition-all hover:scale-105 font-medium"
                 >
                    <CheckCircle size={18} />
                    Finish & Consolidate
                 </button>
              )}
           </div>
        </div>
      </section>

      {/* Phrases Section */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-blue-50/50 px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <List className="text-blue-600" size={20} />
          <h2 className="text-lg font-semibold text-slate-800">Key Phrases</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-xs uppercase tracking-wider text-slate-500">
                <th className="px-6 py-4 font-semibold w-1/2">English Phrase</th>
                <th className="px-6 py-4 font-semibold w-1/2">Chinese Translation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.phrases.map((item, index) => (
                <tr key={index} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4 text-sm text-slate-700">{item.english}</td>
                  <td className="px-6 py-4 text-sm text-slate-700">{item.chinese}</td>
                </tr>
              ))}
              {result.phrases.length === 0 && (
                <tr>
                  <td colSpan={2} className="px-6 py-8 text-center text-slate-500">
                    No phrases extracted.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default AnalysisDisplay;
