'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { api } from '../../services/api';

interface SkillItem {
  _id: string;
  name: string;
  category?: string;
}

interface SkillTagPickerProps {
  skills: SkillItem[];
  selectedIds: string[];
  onToggle: (skillId: string) => void;
  onSkillCreated?: (newSkill: SkillItem) => void;
  label?: string;
  allowCustomCreate?: boolean;
  maxHeightClass?: string;
}

export const SkillTagPicker: React.FC<SkillTagPickerProps> = ({
  skills,
  selectedIds,
  onToggle,
  onSkillCreated,
  label = 'Required Skills (Used by Smart Task Assignment Engine)',
  allowCustomCreate = true,
  maxHeightClass = 'max-h-36',
}) => {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [isAdding, setIsAdding] = useState(false);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(skills.map((s) => s.category || 'General').filter(Boolean))
    ).sort();
    return ['All', ...unique];
  }, [skills]);

  const filteredSkills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skills.filter((s) => {
      const catMatch =
        activeCategory === 'All' || (s.category || 'General') === activeCategory;
      const textMatch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.category || '').toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [skills, search, activeCategory]);

  const hasExactMatch = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Boolean(q) && skills.some((s) => s.name.toLowerCase() === q);
  }, [skills, search]);

  const handleCreateCustomSkill = async () => {
    const cleanName = search.trim();
    if (!cleanName || isAdding) return;
    setIsAdding(true);
    try {
      const res: any = await api.post('/skills', {
        name: cleanName,
        category: activeCategory !== 'All' ? activeCategory : 'Data & Analytics',
      });
      if (res.success && res.data?._id) {
        onSkillCreated?.(res.data);
        if (!selectedIds.includes(res.data._id)) {
          onToggle(res.data._id);
        }
        setSearch('');
      }
    } catch (err) {
      console.error('Failed to add custom skill:', err);
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="font-semibold text-slate-700 text-xs">{label}</label>
        {selectedIds.length > 0 && (
          <span className="text-[10px] font-semibold text-[#2563EB] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
            {selectedIds.length} selected
          </span>
        )}
      </div>

      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
        {/* Search Input + Quick Custom Add */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Excel, Power BI, Tableau, Data Analyst, AI, ML, Python..."
              className="w-full rounded-md border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear skill search"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {allowCustomCreate && search.trim().length >= 2 && !hasExactMatch && (
            <button
              type="button"
              disabled={isAdding}
              onClick={handleCreateCustomSkill}
              className="inline-flex items-center gap-1 rounded-md bg-[#17243A] hover:bg-[#1E293B] text-white px-2.5 py-1.5 text-[11px] font-medium shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Plus className="h-3 w-3" />
              <span>{isAdding ? 'Adding...' : 'Add Skill'}</span>
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {categories.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#17243A] text-white border-[#17243A]'
                    : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Tag Selector Grid */}
        <div className={`flex flex-wrap gap-1.5 ${maxHeightClass} overflow-y-auto pt-0.5`}>
          {filteredSkills.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-2 px-1">
              No matching skills found.
              {allowCustomCreate && search.trim().length >= 2
                ? ' Click "Add Skill" above to create it.'
                : ''}
            </p>
          ) : (
            filteredSkills.map((s) => {
              const isSelected = selectedIds.includes(s._id);
              return (
                <button
                  type="button"
                  key={s._id}
                  onClick={() => onToggle(s._id)}
                  className={`text-[11px] font-medium px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {s.name}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
