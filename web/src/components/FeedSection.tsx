import React, { useState, useEffect, useCallback } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Calendar,
  MapPin,
  Pin,
  Clock,
  ChevronRight,
  PlusCircle,
  Send,
  Search,
  X,
  Ticket,
  Sparkles,
  Users,
  Award,
  Flame,
} from 'lucide-react';
import { supabase, isNetworkFetchError, emitBackendOffline } from '../lib/supabase';
import { FALLBACK_POSTS, FALLBACK_EVENTS } from '../lib/fallbackData';
import { Post, Event, Profile, ManagedSociety, PostComment } from '../types';
import { useToast } from './Toast';
import { formatPKTDate, getRelativeTime } from '../utils/date';
import { normalizeSearchQuery } from '../utils/search';
import { ErrorState } from './common/ErrorState';
import { Modal } from './common/Modal';
import { MarqueeTicker } from './common/MarqueeTicker';
import { StatCounter } from './common/StatCounter';

interface FeedSectionProps {
  currentUser: Profile | null;
  managedSocieties?: ManagedSociety[];
  eventsRefreshKey?: number;
  onRequireAuth: () => void;
  onNavigateToCalendar: () => void;
  onNavigateToSocieties: () => void;
  onRegisterEvent: (event: Event) => void;
  cachedPosts?: Post[];
  cachedEvents?: Event[];
  onCacheData?: (posts: Post[], events: Event[]) => void;
}

export const FeedSection: React.FC<FeedSectionProps> = ({
  currentUser,
  managedSocieties = [],
  eventsRefreshKey = 0,
  onRequireAuth,
  onNavigateToCalendar,
  onNavigateToSocieties: _onNavigateToSocieties,
  onRegisterEvent,
  cachedPosts = [],
  cachedEvents = [],
  onCacheData,
}) => {
  const { showToast } = useToast();
  const [posts, setPosts] = useState<Post[]>(cachedPosts);
  const [events, setEvents] = useState<Event[]>(cachedEvents);
  const [loading, setLoading] = useState(cachedPosts.length === 0);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Comments modal state
  const [activeCommentsPost, setActiveCommentsPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  // Create post modal state (restricted to managed societies)
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostIsPublic, setNewPostIsPublic] = useState(true);
  const [selectedSocietyId, setSelectedSocietyId] = useState('');
  const [submittingPost, setSubmittingPost] = useState(false);
  const [registeredEventIds, setRegisteredEventIds] = useState<Set<string>>(new Set());

  const canPublishPosts = managedSocieties.length > 0;

  useEffect(() => {
    if (managedSocieties.length > 0 && !managedSocieties.some((s) => s.id === selectedSocietyId)) {
      setSelectedSocietyId(managedSocieties[0].id);
    }
  }, [managedSocieties, selectedSocietyId]);

  const fetchData = useCallback(async () => {
    setFetchError(null);
    try {
      const { data: postsData, error: postsErr } = await supabase
        .from('posts')
        .select(`
          *,
          society:societies(*),
          author:profiles(*)
        `)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false });

      if (postsErr) throw postsErr;

      const { data: likesData } = await supabase.from('post_likes').select('post_id, user_id');
      const { data: commentsCountData } = await supabase.from('post_comments').select('post_id');

      const likesCountMap: Record<string, number> = {};
      const userLikedSet = new Set<string>();

      (likesData || []).forEach((like) => {
        likesCountMap[like.post_id] = (likesCountMap[like.post_id] || 0) + 1;
        if (currentUser && like.user_id === currentUser.id) {
          userLikedSet.add(like.post_id);
        }
      });

      const commentsCountMap: Record<string, number> = {};
      (commentsCountData || []).forEach((c) => {
        commentsCountMap[c.post_id] = (commentsCountMap[c.post_id] || 0) + 1;
      });

      const processedPosts: Post[] = (postsData || []).map((p: any) => ({
        ...p,
        likes_count: likesCountMap[p.id] || 0,
        comments_count: commentsCountMap[p.id] || 0,
        user_has_liked: userLikedSet.has(p.id),
      }));

      setPosts(processedPosts);

      const { data: eventsData } = await supabase
        .from('events')
        .select(`*, society:societies(*)`)
        .gte('end_time', new Date().toISOString())
        .order('start_time', { ascending: true })
        .limit(4);

      const processedEvents = eventsData || [];
      setEvents(processedEvents);
      emitBackendOffline(false);

      if (onCacheData) {
        onCacheData(processedPosts, processedEvents);
      }

      if (currentUser) {
        const { data: regData, error: regErr } = await supabase
          .from('event_registrations')
          .select('event_id')
          .eq('user_id', currentUser.id)
          .eq('status', 'registered');
        if (!regErr) {
          setRegisteredEventIds(new Set((regData || []).map((r: any) => r.event_id)));
        }
      } else {
        setRegisteredEventIds(new Set());
      }
    } catch (err: any) {
      if (isNetworkFetchError(err)) {
        emitBackendOffline(true);
        const upcoming = FALLBACK_EVENTS.filter(
          (e) => new Date(e.end_time).getTime() >= Date.now()
        );
        setPosts(FALLBACK_POSTS);
        setEvents(upcoming);
        if (onCacheData) {
          onCacheData(FALLBACK_POSTS, upcoming);
        }
      } else {
        console.error('Error fetching feed:', err);
        setFetchError(err.message || 'Failed to load campus announcements.');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, onCacheData]);

  useEffect(() => {
    void fetchData();
  }, [fetchData, eventsRefreshKey]);

  const handleToggleLike = async (post: Post) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const hasLiked = post.user_has_liked;
    const newCount = (post.likes_count || 0) + (hasLiked ? -1 : 1);

    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, user_has_liked: !hasLiked, likes_count: Math.max(0, newCount) }
          : p
      )
    );

    try {
      if (hasLiked) {
        const { error } = await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', currentUser.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('post_likes')
          .insert({ post_id: post.id, user_id: currentUser.id });
        if (error) throw error;
      }
    } catch (err: any) {
      if (!isNetworkFetchError(err)) {
        console.error('Like toggle failed:', err);
        showToast(err?.message || 'Could not update like.', 'error');
        void fetchData();
      }
    }
  };

  const handleOpenComments = async (post: Post) => {
    setActiveCommentsPost(post);
    setLoadingComments(true);
    try {
      const { data, error } = await supabase
        .from('post_comments')
        .select(`*, user:profiles(*)`)
        .eq('post_id', post.id)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setComments(data || []);
    } catch (err) {
      if (!isNetworkFetchError(err)) {
        console.error('Error fetching comments:', err);
      }
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleAddComment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newCommentText.trim() || !activeCommentsPost) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }

    setSubmittingComment(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        onRequireAuth();
        return;
      }

      const newComment = {
        post_id: activeCommentsPost.id,
        user_id: sessionData.session.user.id,
        content: newCommentText.trim(),
      };

      const { data, error } = await supabase
        .from('post_comments')
        .insert(newComment)
        .select(`*, user:profiles(*)`)
        .single();

      if (error) throw error;

      setComments((prev) => [...prev, data]);
      setNewCommentText('');
      showToast('Comment posted successfully!', 'success');

      setPosts((prev) =>
        prev.map((p) =>
          p.id === activeCommentsPost.id
            ? { ...p, comments_count: (p.comments_count || 0) + 1 }
            : p
        )
      );
    } catch (err: any) {
      console.error('Error posting comment:', err);
      showToast(err?.message || 'Failed to post comment.', 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSharePost = async (post: Post) => {
    const shareUrl = window.location.href;
    const shareText = `${post.title} | UET Societies Hub`;

    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        showToast('Link copied to clipboard!', 'success');
        return;
      } catch (err) {
        console.warn('Clipboard write error:', err);
      }
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: post.title,
          text: post.content.slice(0, 100),
          url: shareUrl,
        });
        showToast('Shared successfully!', 'success');
      } catch {
        // User cancelled share dialog
      }
    } else {
      showToast('Link copied to clipboard!', 'success');
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostContent.trim() || !selectedSocietyId) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!managedSocieties.some((s) => s.id === selectedSocietyId)) {
      showToast('Only society presidents, admins, or system admins can publish announcements.', 'error');
      return;
    }

    setSubmittingPost(true);
    try {
      const postPayload = {
        society_id: selectedSocietyId,
        author_id: currentUser.id,
        title: newPostTitle.trim(),
        content: newPostContent.trim(),
        media_urls: [],
        is_pinned: false,
        is_public: newPostIsPublic,
      };

      const { data, error } = await supabase
        .from('posts')
        .insert(postPayload)
        .select(`*, society:societies(*), author:profiles(*)`)
        .single();

      if (error) throw error;

      setPosts((prev) => [
        { ...data, likes_count: 0, comments_count: 0, user_has_liked: false },
        ...prev,
      ]);
      setCreatePostOpen(false);
      setNewPostTitle('');
      setNewPostContent('');
      setNewPostIsPublic(true);
      showToast('Announcement published successfully!', 'success');
    } catch (err: any) {
      console.error('Error creating post:', err);
      showToast(err.message || 'Failed to create post. Only authorized society leads can publish.', 'error');
    } finally {
      setSubmittingPost(false);
    }
  };

  const normalizedQuery = normalizeSearchQuery(searchQuery);
  const filteredPosts = posts.filter((p) => {
    if (filterCategory === 'technical' && p.society?.category !== 'Technical') return false;
    if (filterCategory === 'literary' && p.society?.category !== 'Literary') return false;
    if (filterCategory === 'social' && p.society?.category !== 'Social') return false;

    if (!normalizedQuery) return true;
    const titleMatch = normalizeSearchQuery(p.title).includes(normalizedQuery);
    const contentMatch = normalizeSearchQuery(p.content).includes(normalizedQuery);
    const societyMatch = p.society?.name
      ? normalizeSearchQuery(p.society.name).includes(normalizedQuery)
      : false;
    return titleMatch || contentMatch || societyMatch;
  });

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Modern Airy Light Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-white via-emerald-50/60 to-teal-50/90 border border-emerald-200/70 rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-emerald-300/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-16 w-72 h-72 bg-teal-200/25 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-emerald-200/90 text-teal-800 text-xs font-semibold shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Official UET Student Council Platform
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-[1.15]">
              Where Engineering Leadership Meets{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-700 to-emerald-600">
                Innovation
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-xl">
              Stay ahead with real-time official bulletins, hackathons, annual symposiums, and recruitment drives across all chartered societies of UET Lahore.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 w-full lg:w-auto shrink-0">
            <StatCounter label="Chartered Societies" target={24} suffix="+" icon={<Award className="w-4 h-4 text-teal-700" />} />
            <StatCounter label="Active Members" target={1850} suffix="+" icon={<Users className="w-4 h-4 text-teal-700" />} />
            <StatCounter label="Campus Hackathons" target={42} suffix="" icon={<Flame className="w-4 h-4 text-teal-700" />} />
            <StatCounter label="Flagship Events" target={115} suffix="+" icon={<Calendar className="w-4 h-4 text-teal-700" />} />
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-emerald-200/60 relative z-10">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-2.5 uppercase tracking-wider">
            <span>Official Chartered Student Societies</span>
            <span className="text-teal-700">UET Lahore Accreditation</span>
          </div>
          <MarqueeTicker />
        </div>
      </section>

      {/* Flagship Events Showcase */}
      <section className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-200/70 rounded-xl text-teal-700">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                Upcoming Flagship Events &amp; Hackathons
              </h2>
              <p className="text-xs text-slate-500">
                Official UET student competitions, declamations &amp; symposiums
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateToCalendar}
            className="flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-teal-600 transition cursor-pointer"
          >
            <span>View Full Calendar</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.length > 0 ? (
            events.map((evt) => {
              const startDate = formatPKTDate(evt.start_time);
              return (
                <div
                  key={evt.id}
                  className="tech-card bg-slate-50/60 hover:bg-white border border-slate-200/90 hover:border-emerald-300 rounded-2xl p-4 flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-[10px] font-bold tracking-wide uppercase px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-teal-800 truncate">
                        {evt.society?.name || 'UET Campus'}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 text-teal-600" /> {startDate}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-800 transition line-clamp-2">
                      {evt.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">{evt.description}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200/70 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1 truncate max-w-[60%]">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{evt.venue}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => onRegisterEvent(evt)}
                      className="text-xs font-bold text-teal-700 hover:text-teal-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>{registeredEventIds.has(evt.id) ? 'Registered' : 'Register'}</span>
                      <span>&rarr;</span>
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="col-span-full py-10 text-center text-sm text-slate-500">
              No upcoming events scheduled right now.
            </div>
          )}
        </div>
      </section>

      {/* Feed Controls */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'All Updates' },
            { id: 'technical', label: 'Technical & Hackathons' },
            { id: 'literary', label: 'Debating & Literary' },
            { id: 'social', label: 'Social & Welfare' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                filterCategory === cat.id
                  ? 'bg-teal-700 text-white shadow-sm shadow-teal-900/20'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search announcements..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 shadow-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear announcement search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {canPublishPosts && (
            <button
              type="button"
              onClick={() => setCreatePostOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-200 text-xs font-bold text-teal-800 transition cursor-pointer shrink-0 shadow-sm"
            >
              <PlusCircle className="w-4 h-4 text-teal-700" />
              <span>Post Update</span>
            </button>
          )}
        </div>
      </div>

      {fetchError && posts.length === 0 && (
        <ErrorState
          title="Failed to Load Campus Bulletins"
          message={fetchError}
          onRetry={() => void fetchData()}
        />
      )}

      {/* Feed Cards */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4 animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-slate-200/80" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-4 w-40 bg-slate-200/80 rounded" />
                  <div className="h-3 w-24 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="h-5 w-3/4 bg-slate-200/80 rounded" />
              <div className="space-y-2">
                <div className="h-3.5 w-full bg-slate-100 rounded" />
                <div className="h-3.5 w-5/6 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredPosts.length > 0 ? (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const timeAgo = getRelativeTime(post.created_at);
            return (
              <article
                key={post.id}
                className="tech-card bg-white border border-slate-200/90 hover:border-emerald-300 rounded-3xl p-5 sm:p-6 transition-all"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100/70 border border-emerald-200/80 flex items-center justify-center font-extrabold text-teal-800 text-sm">
                      {post.society?.name?.charAt(0) || 'U'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm">
                          {post.society?.name || 'UET Campus'}
                        </span>
                        {post.is_pinned && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            <Pin className="w-2.5 h-2.5" /> Pinned
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium">
                        {post.society?.category} &bull; {timeAgo}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 mb-4">
                  <h3 className="text-base font-extrabold text-slate-900 leading-snug tracking-tight">
                    {post.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 whitespace-pre-line leading-relaxed">
                    {post.content}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(post)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition cursor-pointer ${
                        post.user_has_liked
                          ? 'bg-rose-50 text-rose-600 font-bold border border-rose-200'
                          : 'hover:bg-slate-50 hover:text-rose-600 border border-transparent'
                      }`}
                      aria-label="Like post"
                    >
                      <Heart className={`w-4 h-4 ${post.user_has_liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                      <span>{post.likes_count || 0}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleOpenComments(post)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-emerald-50 hover:text-teal-700 transition cursor-pointer"
                      aria-label="View comments"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{post.comments_count || 0}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleSharePost(post)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer font-medium"
                    aria-label="Share announcement"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center shadow-sm">
          <p className="text-slate-500 text-sm">
            {searchQuery
              ? `No announcements matching "${searchQuery}".`
              : 'No bulletins found in this category.'}
          </p>
        </div>
      )}

      {/* Comments Modal */}
      <Modal
        isOpen={!!activeCommentsPost}
        onClose={() => setActiveCommentsPost(null)}
        title="Official Discussion Thread"
        description={activeCommentsPost ? `${activeCommentsPost.society?.name || 'UET Campus'} • ${activeCommentsPost.title}` : undefined}
        maxWidth="max-w-lg"
      >
        <div className="p-6 space-y-4 max-h-[75vh] flex flex-col">
          <div className="flex-1 overflow-y-auto space-y-3 min-h-[200px] max-h-[360px] pr-1">
            {loadingComments ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading comments...</div>
            ) : comments.length > 0 ? (
              comments.map((comment) => (
                <div key={comment.id} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {comment.user?.full_name || 'UET Student'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {getRelativeTime(comment.created_at)}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{comment.content}</p>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No comments yet. Start the conversation below!
              </div>
            )}
          </div>

          <form onSubmit={handleAddComment} className="pt-3 border-t border-slate-100 flex items-center gap-2">
            <input
              type="text"
              placeholder={currentUser ? 'Write a respectful comment...' : 'Sign in to comment'}
              disabled={!currentUser || submittingComment}
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={!currentUser || submittingComment || !newCommentText.trim()}
              className="p-2.5 bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white rounded-xl shadow-sm transition cursor-pointer"
              aria-label="Post comment"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </Modal>

      {/* Create Post Modal */}
      <Modal
        isOpen={createPostOpen}
        onClose={() => setCreatePostOpen(false)}
        title="Publish Campus Bulletin"
        description="Official communication for registered student societies"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreatePost} className="p-6 space-y-4 text-xs">
          <div>
            <label htmlFor="create-post-society" className="text-slate-700 font-semibold block mb-1">
              Publishing Society
            </label>
            <select
              id="create-post-society"
              value={selectedSocietyId}
              onChange={(e) => setSelectedSocietyId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              {managedSocieties.map((soc) => (
                <option key={soc.id} value={soc.id}>
                  {soc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="create-post-visibility" className="text-slate-700 font-semibold block mb-1">
              Audience Visibility
            </label>
            <select
              id="create-post-visibility"
              value={newPostIsPublic ? 'public' : 'members'}
              onChange={(e) => setNewPostIsPublic(e.target.value === 'public')}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              <option value="public">Public (Visible to all students &amp; guests)</option>
              <option value="members">Members Only (Society members &amp; execs)</option>
            </select>
          </div>

          <div>
            <label htmlFor="create-post-title" className="text-slate-700 font-semibold block mb-1">
              Bulletin Headline
            </label>
            <input
              id="create-post-title"
              type="text"
              required
              placeholder="e.g. CodeSpree 2026: Round 1 Qualification Results"
              value={newPostTitle}
              onChange={(e) => setNewPostTitle(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="create-post-content" className="text-slate-700 font-semibold block mb-1">
              Official Body / Announcement Text
            </label>
            <textarea
              id="create-post-content"
              required
              rows={4}
              placeholder="Detailed announcement, guidelines, venue details, and requirements..."
              value={newPostContent}
              onChange={(e) => setNewPostContent(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-600 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCreatePostOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingPost}
              className="px-5 py-2 bg-teal-700 hover:bg-teal-600 text-white font-semibold rounded-xl shadow-sm transition cursor-pointer"
            >
              {submittingPost ? 'Publishing...' : 'Publish Announcement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
