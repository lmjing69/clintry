import React from 'react';
import { Search, Stethoscope, Sparkles, Calendar } from 'lucide-react';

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
    <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 shadow-xs mb-6">
      {/* Top Bar: Search input & Date picker */}
      <div className="flex flex-col md:flex-row gap-4 mb-5">
        {/* Main Search Input */}
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search doctors by name, specialty, condition (e.g. Dr. Alice, Cardiology, Skin)..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-10 py-3 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/10 transition-all font-medium"
          />
          {searchTerm && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-800 bg-slate-200 px-2 py-0.5 rounded-md font-medium"
            >
              Clear
            </button>
          )}
        </div>

        {/* Date Selector */}
        <div className="relative min-w-[200px]">
          <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="date"
            value={selectedDate}
            min={new Date().toISOString().split('T')[0]}
            onChange={(e) => onDateChange(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3 py-3 text-sm text-slate-800 font-semibold focus:bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/10 transition-all cursor-pointer"
          />
        </div>
      </div>

      {/* Specialty Filter Pills */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Stethoscope className="h-3.5 w-3.5 text-blue-600" />
            Specialties & Departments
          </span>
          <span className="text-xs text-slate-500 font-medium">
            Showing <strong className="text-slate-900 font-bold">{totalCount}</strong> specialist{totalCount !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-slate-200">
          <button
            onClick={() => onDepartmentSelect('')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
              selectedDepartmentId === ''
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-400" />
            All Specialties
          </button>

          {departments.map((dept) => {
            const isSelected = selectedDepartmentId === dept.id;
            return (
              <button
                key={dept.id}
                onClick={() => onDepartmentSelect(dept.id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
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
