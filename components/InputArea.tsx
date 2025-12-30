import React, { useRef, useState } from 'react';
import { FileText, Upload, X, FileType, Plus } from 'lucide-react';

interface InputAreaProps {
  label: string;
  files: File[];
  onFilesChange: (files: File[]) => void;
  language: 'English' | 'Chinese';
}

const InputArea: React.FC<InputAreaProps> = ({ label, files, onFilesChange, language }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFiles = Array.from(e.dataTransfer.files).filter(
        (file: File) => file.type === 'application/pdf'
      );
      
      if (droppedFiles.length > 0) {
        onFilesChange([...files, ...droppedFiles]);
      }
      
      if (droppedFiles.length !== e.dataTransfer.files.length) {
        alert('Some files were skipped. Only PDF files are allowed.');
      }
    }
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFiles = Array.from(e.target.files);
      onFilesChange([...files, ...selectedFiles]);
    }
    // Reset input so the same file can be selected again if needed
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFile = (indexToRemove: number, e: React.MouseEvent) => {
    e.stopPropagation();
    onFilesChange(files.filter((_, index) => index !== indexToRemove));
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <FileText size={16} className="text-indigo-500" />
          {label}
        </label>
        <span className="text-xs font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
          {language} PDF{files.length > 1 ? 's' : ''} ({files.length})
        </span>
      </div>
      
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`
          flex-1 w-full rounded-xl border-2 border-dashed transition-all duration-200 flex flex-col relative overflow-hidden
          ${isDragging 
              ? 'border-indigo-500 bg-indigo-50' 
              : 'border-slate-200 bg-white hover:border-indigo-300'
          }
          min-h-[250px]
        `}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileSelect}
          accept=".pdf"
          multiple
          className="hidden"
        />

        {files.length > 0 ? (
          <div className="flex flex-col h-full">
            {/* File List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[300px] custom-scrollbar">
              {files.map((file, index) => (
                <div 
                  key={`${file.name}-${index}`}
                  className="flex items-center justify-between p-3 bg-slate-50 border border-slate-100 rounded-lg group hover:border-indigo-200 transition-colors"
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <div className="bg-white p-2 rounded-md shadow-sm shrink-0">
                      <FileType size={20} className="text-indigo-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate max-w-[180px] sm:max-w-[220px]">
                        {file.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatFileSize(file.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => removeFile(index, e)}
                    className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                    title="Remove file"
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
            
            {/* Add More Button */}
            <div className="p-4 border-t border-slate-100 bg-slate-50/50">
              <button
                onClick={handleClick}
                className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-lg border border-dashed border-slate-300 text-slate-600 hover:text-indigo-600 hover:border-indigo-400 hover:bg-white transition-all text-sm font-medium"
              >
                <Plus size={16} />
                Add another PDF
              </button>
            </div>
          </div>
        ) : (
          <div 
            onClick={handleClick}
            className="flex-1 flex flex-col items-center justify-center p-6 cursor-pointer hover:bg-slate-50 transition-colors"
          >
            <div className={`mb-3 p-3 rounded-full ${isDragging ? 'bg-indigo-200 text-indigo-700' : 'bg-slate-100 text-slate-400'}`}>
              <Upload size={32} />
            </div>
            <p className="text-sm font-medium text-slate-700 mb-1 text-center">
              {isDragging ? 'Drop PDFs here' : 'Click or drag PDFs here'}
            </p>
            <p className="text-xs text-slate-400 text-center max-w-[200px]">
              Upload one or more {language} standard documents
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default InputArea;