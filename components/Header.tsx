import React from 'react';
import { Languages, BookOpen } from 'lucide-react';

const Header: React.FC = () => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg text-white">
            <BookOpen size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Standard Linguist</h1>
            <p className="text-xs text-slate-500 font-medium">Bilingual Analysis & Glossary Generator</p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-sm text-slate-600 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200">
          <Languages size={16} />
          <span>English ↔ Chinese</span>
        </div>
      </div>
    </header>
  );
};

export default Header;