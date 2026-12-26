import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  ShieldAlert,
  Send,
  Lock,
} from 'lucide-react';
import { supabase, isNetworkFetchError, emitBackendOffline } from '../lib/supabase';
import { FALLBACK_GROUPS, FALLBACK_MESSAGES } from '../lib/fallbackData';
import { Group, GroupMessage, Profile } from '../types';
import { useToast } from './Toast';
import { formatPKTTime } from '../utils/date';
import { ErrorState } from './common/ErrorState';

interface GroupsSectionProps {
  currentUser: Profile | null;
  onRequireAuth: () => void;
  cachedGroups?: Group[];
  onCacheGroups?: (groups: Group[]) => void;
}

export const GroupsSection: React.FC<GroupsSectionProps> = ({
  currentUser,
  onRequireAuth,
  cachedGroups = [],
  onCacheGroups,
}) => {
  const { showToast } = useToast();
  const [groups, setGroups] = useState<Group[]>(cachedGroups);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(
    cachedGroups.length > 0 ? cachedGroups[0] : null
  );
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchGroups = useCallback(async () => {
    setFetchError(null);
    try {
      const { data, error } = await supabase
        .from('groups')
        .select(`*, society:societies(*)`)
        .order('name', { ascending: true });

      if (error) throw error;
      const processed = data || [];
      setGroups(processed);
      emitBackendOffline(false);

      if (onCacheGroups) onCacheGroups(processed);

      if (processed.length > 0) {
        setSelectedGroup((prev) => prev || processed[0]);
      }
    } catch (err: any) {
      if (isNetworkFetchError(err)) {
        emitBackendOffline(true);
        setGroups(FALLBACK_GROUPS);
        setSelectedGroup((prev) => prev || FALLBACK_GROUPS[0]);
        if (onCacheGroups) onCacheGroups(FALLBACK_GROUPS);
      } else {
        console.error('Error fetching groups:', err);
        setFetchError(err.message || 'Failed to load working groups.');
      }
    }
  }, [onCacheGroups]);

  const fetchMessages = useCallback(async (groupId: string) => {
    try {
      const { data, error } = await supabase
        .from('group_messages')
        .select(`*, sender:profiles(*)`)
        .eq('group_id', groupId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setMessages(data || []);
    } catch {
      const fallback = FALLBACK_MESSAGES[groupId];
      if (fallback) {
        setMessages(fallback);
      } else {
        setMessages([
          {
            id: 'sys-welcome',
            group_id: groupId,
            sender_id: 'system',
            content:
              'Welcome to the operational working group room. Committee discussions, task logs, and meeting agendas appear here.',
            created_at: new Date(Date.now() - 3600000).toISOString(),
          },
        ]);
      }
    }
  }, []);

  useEffect(() => {
    void fetchGroups();
  }, [fetchGroups, currentUser]);

  useEffect(() => {
    if (selectedGroup) {
      void fetchMessages(selectedGroup.id);
    }
  }, [selectedGroup, fetchMessages]);

  const handleSendMessage = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (!newMessage.trim() || !selectedGroup) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const contentToSend = newMessage.trim();
    setNewMessage('');
    setSending(true);

    try {
      const { data, error } = await supabase
        .from('group_messages')
        .insert({
          group_id: selectedGroup.id,
          sender_id: currentUser.id,
          content: contentToSend,
        })
        .select(`*, sender:profiles(*)`)
        .single();

      if (error) {
        if (isNetworkFetchError(error)) {
          setMessages((prev) => [
            ...prev,
            {
              id: `local-${Date.now()}`,
              group_id: selectedGroup.id,
              sender_id: currentUser.id,
              content: contentToSend,
              created_at: new Date().toISOString(),
              sender: currentUser,
            },
          ]);
          showToast('Message saved locally (offline preview)', 'info');
        } else {
          setNewMessage(contentToSend);
          showToast(error.message || 'You do not have permission to post in this group.', 'error');
        }
      } else {
        setMessages((prev) => [...prev, data]);
        showToast('Message sent to working group', 'success');
      }
    } catch (err: any) {
      if (isNetworkFetchError(err)) {
        setMessages((prev) => [
          ...prev,
          {
            id: `local-${Date.now()}`,
            group_id: selectedGroup.id,
            sender_id: currentUser.id,
            content: contentToSend,
            created_at: new Date().toISOString(),
            sender: currentUser,
          },
        ]);
        showToast('Message saved locally (offline preview)', 'info');
      } else {
        setNewMessage(contentToSend);
        showToast(err?.message || 'Failed to send message.', 'error');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Governance Notice Banner */}
      <div className="bg-amber-50 border border-amber-200/90 rounded-2xl p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs">
          <span className="font-bold text-amber-900 block mb-0.5">
            University Working Group Notice: 30-Day Disappearing Retention Policy
          </span>
          <p className="text-amber-800/85 leading-relaxed">
            In accordance with UET Lahore Student Affairs Data Governance Regulations, all working group communications, committee minutes, and file attachments automatically expire and are permanently purged after 30 days.
          </p>
        </div>
      </div>

      {fetchError && groups.length === 0 && (
        <ErrorState
          title="Failed to Load Working Groups"
          message={fetchError}
          onRetry={() => void fetchGroups()}
        />
      )}

      {/* Main Split View */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm grid grid-cols-1 md:grid-cols-3 min-h-[600px]">
        {/* Sidebar */}
        <div className="border-b md:border-b-0 md:border-r border-slate-200 p-4 space-y-3 bg-slate-50/70">
          <div className="flex items-center justify-between px-2 mb-2">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-4 h-4 text-teal-700" /> Active Groups
            </span>
            <span className="text-[11px] font-bold text-teal-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              {groups.length}
            </span>
          </div>

          <div className="space-y-1.5">
            {groups.map((grp) => {
              const isSelected = selectedGroup?.id === grp.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setSelectedGroup(grp)}
                  className={`w-full text-left p-3 rounded-2xl transition flex items-start gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-white border border-emerald-300 shadow-sm'
                      : 'hover:bg-white/80 border border-transparent'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-xs shrink-0 ${
                    isSelected
                      ? 'bg-teal-700 text-white'
                      : 'bg-emerald-50 border border-emerald-200/70 text-teal-800'
                  }`}>
                    {grp.name.charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="text-xs font-bold text-slate-900 truncate">{grp.name}</h4>
                      <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {grp.society?.name || 'UET Directorate'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chat Pane */}
        <div className="md:col-span-2 flex flex-col justify-between h-[600px] bg-white">
          <div className="p-4 border-b border-slate-100 bg-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center font-extrabold text-teal-800">
                {selectedGroup ? selectedGroup.name.charAt(0) : '#'}
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {selectedGroup ? selectedGroup.name : 'Select a Working Group'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {selectedGroup?.society?.name || 'Authorized Council Members Only'}
                </p>
              </div>
            </div>

            <div className="text-[10px] font-bold text-teal-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Private Room</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#f8faf9]">
            {messages.map((msg) => {
              const isMe = currentUser && msg.sender_id === currentUser.id;
              const isSys = msg.sender_id === 'system';
              const timeDisplay = formatPKTTime(msg.created_at);

              if (isSys) {
                return (
                  <div
                    key={msg.id}
                    className="p-3 rounded-2xl bg-white border border-slate-200/80 text-center max-w-md mx-auto space-y-1 shadow-sm"
                  >
                    <span className="text-[10px] uppercase tracking-wider text-teal-700 font-bold">
                      System Notice
                    </span>
                    <p className="text-xs text-slate-600">{msg.content}</p>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] text-slate-500">
                    <span className="font-bold text-slate-700">
                      {msg.sender?.full_name || 'Student'}
                    </span>
                    <span>&bull;</span>
                    <span className="font-mono text-slate-400">{timeDisplay}</span>
                  </div>

                  <div
                    className={`max-w-md rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                      isMe
                        ? 'bg-teal-700 text-white rounded-br-sm'
                        : 'bg-white text-slate-800 rounded-bl-sm border border-slate-200'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleSendMessage}
            className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
          >
            <input
              type="text"
              placeholder={
                currentUser
                  ? `Message #${selectedGroup?.name || 'group'}...`
                  : 'Sign in to participate in working groups'
              }
              disabled={!currentUser || sending || !selectedGroup}
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={!currentUser || sending || !newMessage.trim() || !selectedGroup}
              className="p-2.5 bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white rounded-xl shadow-sm transition cursor-pointer"
              aria-label="Send message to working group"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
