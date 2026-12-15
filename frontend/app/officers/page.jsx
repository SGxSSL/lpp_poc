"use client";

import { useState } from 'react';
import { LoadError, PageLoading } from '@/components/PageState';
import { useLoad } from '@/lib/useLoad';
import { getOfficers } from '@/services/officerService';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';

export default function OfficersPage() {
  const SortIcon = ({ columnKey }) => {
    const direction = sortConfig.key === columnKey ? sortConfig.direction : undefined;
    if (!direction) return null;
    return direction === 'asc' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />;
  };
  const { data: officers, loading, error, retry } = useLoad(getOfficers);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [searchTerm, setSearchTerm] = useState('');

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortedOfficers = () => {
    if (!sortConfig.key) return officers;

    return [...officers].sort((a, b) => {
      if (a[sortConfig.key] < b[sortConfig.key]) {
        return sortConfig.direction === 'asc' ? -1 : 1;
      }
      if (a[sortConfig.key] > b[sortConfig.key]) {
        return sortConfig.direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
  };

  const getFilteredOfficers = () => {
    return getSortedOfficers().filter(officer => 
      Object.values(officer).some(value => 
        String(value).toLowerCase().includes(searchTerm.trim().toLowerCase())
      )
    );
  };

  if (loading) {
    return <PageLoading title="Officers" label="Loading officers..." />;
  }

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-gray-900">Officers</h1>
        <LoadError message={error.message} onRetry={retry} />
      </div>
    );
  }

  const filteredOfficers = getFilteredOfficers();

  return (
    <div>
      <div className="mb-6 flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-gray-900 mb-4">Officers</h1>
        <div className="relative w-full max-w-md">
          <input
            type="text"
            placeholder="Search officers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          <Search className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
        </div>
      </div>

        <div className="bg-white rounded-lg shadow ">
          <div className='overflow-auto h-[80vh] '>
            <table className="min-w-full divide-y  divide-gray-200">
              <thead className="bg-gray-50 sticky top-0 z-10">
                <tr>
                  {[
                    { key: 'id', label: 'ID' },
                    { key: 'name', label: 'Name' },
                    { key: 'region', label: 'Region' },
                    { key: 'specialty', label: 'Specialty' },
                    { key: 'experience_years', label: 'Experience (Years)' },
                    { key: 'created_at', label: 'Join Date' },
                  ].map(({ key, label }) => (
                    <th
                      key={key}
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort(key)}
                    >
                      <div className="flex items-center gap-1">
                        {label}
                        <SortIcon columnKey={key} />
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredOfficers.map((officer) => (
                  <tr key={officer.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {officer.id}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {officer.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {officer.region || 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {officer.specialty || 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {officer.experience_years ?? 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(officer.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredOfficers.length === 0 && (
              <div role="status" className="p-6 text-center text-sm text-gray-600">
                {officers.length === 0 ? (
                  <p>No officers yet. They will appear here once they are added.</p>
                ) : (
                  <>
                    <p className="wrap-anywhere">
                      No officers match &ldquo;{searchTerm.trim()}&rdquo;.
                    </p>
                    <button
                      onClick={() => setSearchTerm('')}
                      className="mt-2 px-3 py-2 font-medium text-indigo-700 hover:text-indigo-900"
                    >
                      Clear search
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
    </div>
  );
}
