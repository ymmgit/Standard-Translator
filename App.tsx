import React, { useState, useRef } from 'react';
import Header from './components/Header';
import InputArea from './components/InputArea';
import AnalysisDisplay from './components/AnalysisDisplay';
import { analyzeStandard } from './services/geminiService';
import { AnalysisResult } from './types';
import { Sparkles, AlertCircle, Save, FolderOpen, Download } from 'lucide-react';

// 12MB limit to ensure base64 payload (which adds ~33%) stays under API/Browser limits (~20MB)
const MAX_TOTAL_SIZE_MB = 12;
const MAX_TOTAL_SIZE_BYTES = MAX_TOTAL_SIZE_MB * 1024 * 1024;

const App: React.FC = () => {
  const [englishFiles, setEnglishFiles] = useState<File[]>([]);
  const [chineseFiles, setChineseFiles] = useState<File[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const loadFileInputRef = useRef<HTMLInputElement>(null);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          // Remove the data URL prefix (e.g., "data:application/pdf;base64,")
          const base64Data = reader.result.split(',')[1];
          resolve(base64Data);
        } else {
          reject(new Error('Failed to read file as base64'));
        }
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const calculateTotalSize = () => {
    const englishSize = englishFiles.reduce((acc, file) => acc + file.size, 0);
    const chineseSize = chineseFiles.reduce((acc, file) => acc + file.size, 0);
    return englishSize + chineseSize;
  };

  const formatSize = (bytes: number) => {
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  const handleAnalyze = async () => {
    if (englishFiles.length === 0 || chineseFiles.length === 0) {
      setError('Please upload at least one English PDF and one Chinese PDF to proceed.');
      return;
    }

    const totalSize = calculateTotalSize();
    if (totalSize > MAX_TOTAL_SIZE_BYTES) {
      setError(`Total file size (${formatSize(totalSize)}) exceeds the limit of ${MAX_TOTAL_SIZE_MB}MB. Please compress your PDFs or analyze smaller sections at a time.`);
      return;
    }

    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const englishBase64Promises = englishFiles.map(file => fileToBase64(file));
      const englishBase64s = await Promise.all(englishBase64Promises);

      const chineseBase64Promises = chineseFiles.map(file => fileToBase64(file));
      const chineseBase64s = await Promise.all(chineseBase64Promises);

      const data = await analyzeStandard(englishBase64s, chineseBase64s);
      setResult(data);
    } catch (err) {
      console.error(err);
      let errorMessage = 'An unexpected error occurred during analysis.';
      
      if (err instanceof Error) {
        if (err.message.includes('xhr error') || err.message.includes('Rpc failed')) {
          errorMessage = 'Network request failed. This usually happens when files are too large or the internet connection is unstable. Please try fewer or smaller files.';
        } else {
          errorMessage = err.message;
        }
      }
      
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    setEnglishFiles([]);
    setChineseFiles([]);
    setResult(null);
    setError(null);
  };

  // Permanent Storage: Download JSON
  const handleDownloadProject = () => {
    if (!result) return;
    
    const now = new Date();
    // Format: YYYY-MM-DD_HH-mm
    const timestamp = now.toISOString().replace(/T/, '_').replace(/:/g, '-').split('.')[0].slice(0, 16);
    const filename = `StandardLinguist_Project_${timestamp}.json`;
    
    const dataStr = JSON.stringify(result, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Load Project from JSON
  const handleLoadProjectClick = () => {
    loadFileInputRef.current?.click();
  };

  const handleLoadFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        if (typeof event.target?.result === 'string') {
          const parsedData = JSON.parse(event.target.result) as AnalysisResult;
          // Basic validation to check if it has the right shape
          if (parsedData.glossary && Array.isArray(parsedData.glossary)) {
             setResult(parsedData);
             setError(null);
          } else {
             setError("Invalid project file format.");
          }
        }
      } catch (err) {
        setError("Failed to parse project file.");
      }
    };
    reader.readAsText(file);
    // Reset
    if (loadFileInputRef.current) loadFileInputRef.current.value = '';
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20 relative">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Hidden input for loading projects */}
        <input 
          type="file" 
          ref={loadFileInputRef} 
          onChange={handleLoadFileChange} 
          accept=".json" 
          className="hidden" 
        />

        {/* Top Controls (Load Project) */}
        {!result && (
           <div className="flex justify-end mb-4">
             <button 
               onClick={handleLoadProjectClick}
               className="flex items-center gap-2 text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
             >
               <FolderOpen size={18} /> Load Saved Project
             </button>
           </div>
        )}

        {/* Input Section */}
        <section className={`mb-8 animate-fade-in-up ${result ? 'hidden' : 'block'}`}>
          <div className="flex justify-between items-center mb-4">
             <div>
                <h2 className="text-lg font-semibold text-slate-800">Source Documents</h2>
                <p className="text-sm text-slate-500">
                  Upload the full original standard and its translation. 
                  <span className="ml-1 text-slate-400">(Max total size: {MAX_TOTAL_SIZE_MB}MB)</span>
                </p>
             </div>
             <div className="flex gap-2">
               <button 
                  onClick={handleClear}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100 px-3 py-1.5 rounded-lg transition-colors"
                >
                  Clear All
               </button>
             </div>
          </div>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-auto lg:h-[400px]">
            <InputArea 
              label="Original Standard (English)" 
              files={englishFiles}
              onFilesChange={setEnglishFiles}
              language="English"
            />
            <InputArea 
              label="Translated Version (Chinese)" 
              files={chineseFiles}
              onFilesChange={setChineseFiles}
              language="Chinese"
            />
          </div>
        </section>

        {/* Action Section */}
        {!result && (
          <div className="flex justify-center mb-12">
            <button
              onClick={handleAnalyze}
              disabled={isLoading || (englishFiles.length === 0 || chineseFiles.length === 0)}
              className={`
                group relative flex items-center gap-3 px-8 py-4 rounded-full font-bold text-white shadow-lg shadow-indigo-200 transition-all transform
                ${isLoading || (englishFiles.length === 0 || chineseFiles.length === 0)
                  ? 'bg-indigo-400 cursor-not-allowed' 
                  : 'bg-indigo-600 hover:bg-indigo-700 hover:scale-105 hover:shadow-xl active:scale-95'
                }
              `}
            >
              {isLoading && (
                 <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white absolute left-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              )}
              <Sparkles size={20} className={isLoading ? 'opacity-0' : 'opacity-100'} />
              <span className={isLoading ? 'pl-8' : ''}>{isLoading ? 'Analyzing Documents...' : 'Analyze Standard'}</span>
            </button>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="max-w-3xl mx-auto mb-8 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-red-700 animate-fade-in">
            <AlertCircle size={20} className="mt-0.5 flex-shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Results Section */}
        {result && (
          <div className="max-w-5xl mx-auto mb-20">
             <div className="mb-6 flex items-center justify-between">
                <button 
                  onClick={() => setResult(null)}
                  className="text-sm text-slate-500 hover:text-indigo-600 flex items-center gap-1 transition-colors"
                >
                  ← Start New Analysis
                </button>
                
                <button 
                  onClick={handleLoadProjectClick}
                  className="text-sm text-indigo-600 hover:text-indigo-700 font-medium flex items-center gap-1 transition-colors"
                >
                  <FolderOpen size={16} /> Open Other Project
                </button>
             </div>
            <AnalysisDisplay 
              result={result} 
              onUpdate={setResult} 
              onSaveProject={handleDownloadProject}
            />
          </div>
        )}
        
      </main>

      {/* FAB: Download Project */}
      {result && (
        <button
          onClick={handleDownloadProject}
          className="fixed bottom-8 right-8 p-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-xl hover:shadow-2xl transition-all hover:scale-110 active:scale-95 z-50 flex items-center justify-center group"
          title="Save Project to File"
        >
          <Download size={24} />
          <span className="absolute right-full mr-3 bg-slate-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            Save Project (JSON)
          </span>
        </button>
      )}
    </div>
  );
};

export default App;