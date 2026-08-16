import React from 'react';
import { Search, Filter, Stethoscope, Sparkles, MapPin, Calendar } from 'lucide-react';

interface Specialty {
  id: string;
  name: string;
  code?: string;
}

interface DoctorSearchFiltersProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  selectedDepartmentId: string;
  onDepartmentSelect: (departmentId: string) => void;
  departments: Specialty[];
  selectedDate: string;
  onDateChange: (date: string) => void;
  totalCount: number;
}

export const DoctorSearchFilters: React.FC<DoctorSearchFiltersProps> = ({
  searchTerm,
  onSearchChange,
  selectedDepartmentId,
  onDepartmentSelect,
  departments,
  selectedDate,
  onDateChange,
  totalCount,
}) => {
  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 md:p-6 backdrop-blur-xl shadow-2xl mb-6">
      {/* Top Bar: Search input & Date picker */}
      <div className="flex flex-col md:flex-row gap-4 mb-5">
        {/* Main Search Input */}
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-teal-400/70" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search doctors by name, specialty, condition (e.g. Dr. Alice, Cardiology, Skin)..."
            className="w-full bg-slate-950/70 border border-slate-800 rounded-xl pl-12 pr-4 py-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-teal-500/50 focus:ring-2 focus:ring-teal-500/20 transition-all"
          />
          {searchTerm && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-200 bg-slate-800 px-2 py-1 rounded-md"
            >
              Clear
            </button>
          )}
        </div>

        {/* Date Selector */}
        <div className="relative min-w-[200px]">
          <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-teal-400/70" />
          <input
            type="date"
            value={selectedDate}
            min={new Date().toISOString().split('T')[0]}
            onChange={(e) => onDateChange(e.target.value)}
            className="w-full bg-slate-950/70 border border-slate-800 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-200 focus:outline-none focus:border-teal-500/50 focus:ring-2 focus:ring-teal-500/20 transition-all cursor-pointer"
          />
        </div>
      </div>

      {/* Specialty Filter Pills */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Stethoscope className="h-3.5 w-3.5 text-teal-400" />
            Specialties & Departments
          </span>
          <span className="text-xs text-slate-400 font-medium">
            Showing <strong className="text-teal-400 font-semibold">{totalCount}</strong> specialist{totalCount !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
          <button
            onClick={() => onDepartmentSelect('')}
            className={`px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5 ${
              selectedDepartmentId === ''
                ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-semibold shadow-lg shadow-teal-500/20 scale-[1.02]'
                : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-800/50'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            All Specialties
          </button>

          {departments.map((dept) => {
            const isSelected = selectedDepartmentId === dept.id;
            return (
              <button
                key={dept.id}
                onClick={() => onDepartmentSelect(dept.id)}
                className={`px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all ${
                  isSelected
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-semibold shadow-lg shadow-teal-500/20 scale-[1.02]'
                    : 'bg-slate-950/60 border border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-800/50'
                }`}
              >
                {dept.name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
