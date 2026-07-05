import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getFiles, createFile, updateFile, deleteFile, getStarredFiles, getTrashFiles } from '../lib/api';
import { User } from 'firebase/auth';
import { useNavigate } from 'react-router';
import {
  Folder, FileText, Plus, Search, Star, Trash2, Clock, 
  MoreVertical, LogOut, ChevronRight, FolderPlus, FilePlus, AlertCircle,
  Play, Pause, X, Music
} from 'lucide-react';
import { format } from 'date-fns';
import { getFileStreamUrl } from '../lib/api';

type FileItem = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  createdTime: string;
  starred?: boolean;
  parents?: string[];
  size?: string;
};

export default function Dashboard({ user, onLogout }: { user: User, onLogout: () => void }) {
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState<{id: string, name: string}[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'my-drive' | 'starred' | 'trash'>('my-drive');
  const [isCreatingMenuOpen, setIsCreatingMenuOpen] = useState(false);
  const [sortField, setSortField] = useState<'name' | 'modifiedTime'>('modifiedTime');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [playingAudio, setPlayingAudio] = useState<{ id: string, name: string } | null>(null);

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: files, isLoading, error } = useQuery({
    queryKey: ['files', viewMode, currentFolder, searchQuery],
    queryFn: () => {
      if (viewMode === 'starred') return getStarredFiles();
      if (viewMode === 'trash') return getTrashFiles();
      return getFiles(currentFolder || undefined, searchQuery);
    }
  });

  const createMutation = useMutation({
    mutationFn: (args: { name: string, isFolder: boolean }) => 
      createFile(args.name, args.isFolder, currentFolder || undefined),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['files'] });
      setIsCreatingMenuOpen(false);
      if (!data.mimeType.includes('folder')) {
        navigate(`/doc/${data.id}`);
      }
    }
  });

  const updateMutation = useMutation({
    mutationFn: (args: { id: string, updates: any }) => updateFile(args.id, args.updates),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['files'] })
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteFile(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['files'] })
  });

  const handleCreateFile = () => {
    const name = prompt('Enter document name', 'Untitled Document');
    if (name) createMutation.mutate({ name, isFolder: false });
  };

  const handleCreateFolder = () => {
    const name = prompt('Enter folder name', 'New Folder');
    if (name) createMutation.mutate({ name, isFolder: true });
  };

  const handleToggleStar = (e: React.MouseEvent, file: FileItem) => {
    e.stopPropagation();
    updateMutation.mutate({ id: file.id, updates: { starred: !file.starred } });
  };

  const handleTrash = (e: React.MouseEvent, file: FileItem) => {
    e.stopPropagation();
    updateMutation.mutate({ id: file.id, updates: { trashed: true } });
  };

  const handleRestore = (e: React.MouseEvent, file: FileItem) => {
    e.stopPropagation();
    updateMutation.mutate({ id: file.id, updates: { trashed: false } });
  };

  const handlePermanentDelete = (e: React.MouseEvent, file: FileItem) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to permanently delete this file?')) {
      deleteMutation.mutate(file.id);
    }
  };

  const handleItemClick = (file: FileItem) => {
    if (file.mimeType.includes('folder')) {
      setCurrentFolder(file.id);
      setFolderPath([...folderPath, { id: file.id, name: file.name }]);
      setSearchQuery('');
    } else if (file.mimeType.startsWith('audio/')) {
      setPlayingAudio({ id: file.id, name: file.name });
    } else {
      navigate(`/doc/${file.id}`);
    }
  };

  const navigateUpTo = (index: number) => {
    if (index === -1) {
      setCurrentFolder(null);
      setFolderPath([]);
    } else {
      setCurrentFolder(folderPath[index].id);
      setFolderPath(folderPath.slice(0, index + 1));
    }
  };

  const sortedFiles = useMemo(() => {
    if (!files) return [];
    return [...files].sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      
      // Folders always first unless sorting completely reversed
      const isFolderA = a.mimeType.includes('folder') ? 1 : 0;
      const isFolderB = b.mimeType.includes('folder') ? 1 : 0;
      if (isFolderA !== isFolderB) return isFolderB - isFolderA;

      if (valA < valB) return sortDir === 'asc' ? -1 : 1;
      if (valA > valB) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [files, sortField, sortDir]);

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-gray-950 text-slate-800 dark:text-gray-100 flex font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-white dark:bg-gray-900 border-r border-slate-200 dark:border-gray-800 flex flex-col hidden md:flex">
        <div className="p-6">
          <h1 className="font-bold text-xl tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
            <FileText className="text-blue-600" />
            Cloud Notes
          </h1>
        </div>
        
        <div className="px-4 mb-4 relative">
          <button 
            onClick={() => setIsCreatingMenuOpen(!isCreatingMenuOpen)}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-3 rounded-full font-medium shadow-sm transition-all"
          >
            <Plus size={20} />
            New Document
          </button>
          
          {isCreatingMenuOpen && (
            <div className="absolute top-16 left-4 right-4 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-slate-100 dark:border-gray-700 py-2 z-10">
              <button 
                onClick={handleCreateFile}
                className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-gray-700 flex items-center gap-3 text-slate-700 dark:text-gray-200"
              >
                <FilePlus size={18} className="text-blue-500" />
                Document
              </button>
              <button 
                onClick={handleCreateFolder}
                className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-gray-700 flex items-center gap-3 text-slate-700 dark:text-gray-200"
              >
                <FolderPlus size={18} className="text-slate-400" />
                Folder
              </button>
            </div>
          )}
        </div>

        <nav className="flex-1 px-3 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-3 mb-2 mt-2">Workspace</div>
          <button 
            onClick={() => { setViewMode('my-drive'); setCurrentFolder(null); setFolderPath([]); }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors font-medium ${viewMode === 'my-drive' ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' : 'text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-800'}`}
          >
            <Folder size={18} className={viewMode === 'my-drive' ? 'opacity-70' : 'opacity-70'} /> My Drive
          </button>
          <button 
            onClick={() => setViewMode('starred')}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors font-medium ${viewMode === 'starred' ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' : 'text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-800'}`}
          >
            <Star size={18} className={viewMode === 'starred' ? 'opacity-70' : 'opacity-70'} /> Starred
          </button>
          <button 
            onClick={() => setViewMode('trash')}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-md transition-colors font-medium ${viewMode === 'trash' ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' : 'text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-800'}`}
          >
            <Trash2 size={18} className={viewMode === 'trash' ? 'opacity-70' : 'opacity-70'} /> Trash
          </button>
        </nav>

        <div className="p-4 border-t border-slate-100 dark:border-gray-800">
          <button onClick={onLogout} className="flex items-center gap-3 text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white px-3 py-2 w-full transition-colors font-medium">
            <LogOut size={18} /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 relative">
        <header className="h-16 bg-white dark:bg-gray-900 border-b border-slate-200 dark:border-gray-800 flex items-center justify-between px-6 shrink-0">
          <div className="flex-1 max-w-2xl relative flex items-center gap-4">
            <div className="relative w-full max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder="Search in My Drive..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-100 dark:bg-gray-800 border-none focus:ring-2 focus:ring-blue-500/20 rounded-lg pl-10 pr-4 py-2 text-sm transition-colors"
              />
            </div>
            <div className="h-4 w-px bg-slate-200 dark:bg-gray-700 mx-2 hidden sm:block"></div>
            <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-2 hidden sm:flex">
              <span className="w-2 h-2 rounded-full bg-green-500"></span> Saved to Drive
            </div>
          </div>
          <div className="ml-4 flex items-center gap-3">
            {user.photoURL ? (
              <img src={user.photoURL} alt={user.displayName || 'User'} className="w-8 h-8 rounded-full border border-slate-200 dark:border-gray-700" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-400 flex items-center justify-center font-bold text-xs">
                {user.displayName?.[0] || 'U'}
              </div>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6">
          <div className="mb-6 flex items-center text-sm text-slate-600 dark:text-gray-400">
            <button onClick={() => navigateUpTo(-1)} className="hover:text-slate-900 dark:hover:text-white font-medium">My Drive</button>
            {folderPath.map((folder, idx) => (
              <span key={folder.id} className="flex items-center">
                <ChevronRight size={16} className="mx-1 text-slate-400" />
                <button onClick={() => navigateUpTo(idx)} className="hover:text-slate-900 dark:hover:text-white font-medium truncate max-w-[150px]">
                  {folder.name}
                </button>
              </span>
            ))}
          </div>

          <h2 className="text-xl font-bold mb-4 capitalize text-slate-900 dark:text-white">{viewMode.replace('-', ' ')}</h2>

          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 p-4 rounded-lg flex items-center gap-3 mb-6 border border-red-100 dark:border-red-800">
              <AlertCircle size={20} />
              Error loading files: {(error as Error).message}
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center h-48">
              <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : sortedFiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-slate-500 dark:text-gray-400">
              <Folder size={48} className="mb-4 text-slate-300 dark:text-gray-600" />
              <p>No files found</p>
            </div>
          ) : (
            <div className="bg-white dark:bg-gray-900 rounded-lg shadow-[0_2px_15px_rgba(0,0,0,0.05)] border border-slate-100 dark:border-gray-800 overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-gray-800 bg-slate-50 dark:bg-gray-800/50 text-slate-500 dark:text-gray-400 text-sm">
                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-gray-800" onClick={() => { setSortField('name'); setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); }}>
                      Name {sortField === 'name' && (sortDir === 'asc' ? '↑' : '↓')}
                    </th>
                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-gray-800 hidden sm:table-cell" onClick={() => { setSortField('modifiedTime'); setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); }}>
                      Last modified {sortField === 'modifiedTime' && (sortDir === 'asc' ? '↑' : '↓')}
                    </th>
                    <th className="px-6 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800 text-sm">
                  {sortedFiles.map(file => (
                    <tr 
                      key={file.id} 
                      onClick={() => handleItemClick(file)}
                      className="hover:bg-slate-50 dark:hover:bg-gray-800/50 cursor-pointer transition-colors group"
                    >
                      <td className="px-6 py-4 flex items-center gap-3">
                        {file.mimeType.includes('folder') ? (
                          <Folder size={20} className="text-amber-400 dark:text-amber-500 flex-shrink-0" fill="currentColor" />
                        ) : file.mimeType.startsWith('audio/') ? (
                          <Music size={20} className="text-purple-500 flex-shrink-0" />
                        ) : (
                          <FileText size={20} className="text-blue-500 flex-shrink-0" />
                        )}
                        <span className="font-medium text-slate-800 dark:text-gray-200 truncate">{file.name}</span>
                      </td>
                      <td className="px-6 py-4 text-slate-500 dark:text-gray-400 hidden sm:table-cell">
                        {format(new Date(file.modifiedTime), 'MMM d, yyyy')}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          {viewMode !== 'trash' && (
                            <>
                              <button onClick={(e) => {
                                e.stopPropagation();
                                const newName = prompt('Enter new name', file.name);
                                if (newName && newName !== file.name) {
                                  updateMutation.mutate({ id: file.id, updates: { name: newName } });
                                }
                              }} className="p-2 hover:bg-slate-200 dark:hover:bg-gray-700 rounded-md transition-colors text-slate-400 hover:text-blue-600" title="Rename">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                              </button>
                              <button onClick={(e) => handleToggleStar(e, file)} className="p-2 hover:bg-slate-200 dark:hover:bg-gray-700 rounded-md transition-colors text-slate-400 hover:text-amber-500" title="Star">
                                <Star size={18} fill={file.starred ? "currentColor" : "none"} className={file.starred ? "text-amber-400" : ""} />
                              </button>
                              <button onClick={(e) => handleTrash(e, file)} className="p-2 hover:bg-slate-200 dark:hover:bg-gray-700 rounded-md transition-colors text-slate-400 hover:text-red-500" title="Trash">
                                <Trash2 size={18} />
                              </button>
                            </>
                          )}
                          {viewMode === 'trash' && (
                            <>
                              <button onClick={(e) => handleRestore(e, file)} className="px-3 py-1 bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 rounded-md transition-colors text-sm font-medium text-slate-700 dark:text-gray-300">
                                Restore
                              </button>
                              <button onClick={(e) => handlePermanentDelete(e, file)} className="px-3 py-1 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-900/50 rounded-md transition-colors text-sm font-medium">
                                Delete forever
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Audio Player */}
      {playingAudio && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 shadow-xl rounded-full px-6 py-3 flex items-center gap-6 z-50 animate-in slide-in-from-bottom-10 fade-in duration-300">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-100 dark:bg-purple-900/50 rounded-full flex items-center justify-center text-purple-600 dark:text-purple-400">
              <Music size={20} />
            </div>
            <div className="flex flex-col max-w-[150px] sm:max-w-xs">
              <span className="font-semibold text-sm truncate text-slate-900 dark:text-white">{playingAudio.name}</span>
              <span className="text-xs text-slate-500 dark:text-gray-400">Now Playing</span>
            </div>
          </div>
          <audio 
            src={getFileStreamUrl(playingAudio.id)} 
            controls 
            autoPlay 
            className="h-10"
            style={{ width: '250px' }}
          />
          <button 
            onClick={() => setPlayingAudio(null)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-gray-800 rounded-full text-slate-400 transition-colors"
          >
            <X size={20} />
          </button>
        </div>
      )}
    </div>
  );
}
