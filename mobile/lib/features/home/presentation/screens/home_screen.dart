import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/config/supabase_config.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/error_state_view.dart';
import '../../../../core/widgets/pull_to_refresh_wrapper.dart';
import '../../../../core/widgets/skeleton_loader.dart';
import '../../../auth/presentation/controllers/auth_controller.dart';
import '../../../feed/presentation/controllers/feed_controller.dart';
import '../../../feed/presentation/widgets/post_card.dart';
import '../../../feed/presentation/widgets/event_card.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    final feedTab = ref.watch(feedTabFilterProvider);
    final postsAsync = feedTab == 0
        ? ref.watch(followedFeedProvider)
        : ref.watch(publicFeedProvider);

    final eventsAsync = ref.watch(eventsListProvider);
    final adminSocietiesAsync = ref.watch(userAdminSocietiesProvider);
    final isSocietyAdmin =
        (adminSocietiesAsync.value?.isNotEmpty ?? false) || (user?.isSystemAdmin ?? false);

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                color: AppColors.primaryContainer,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.primary.withValues(alpha: 0.18)),
              ),
              child: const Icon(Icons.school_rounded, color: AppColors.primary, size: 19),
            ),
            const SizedBox(width: 10),
            Flexible(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    'UET Societies Hub',
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 16,
                      letterSpacing: -0.3,
                      color: isDark ? AppColors.darkTextPrimary : AppColors.lightTextPrimary,
                    ),
                  ),
                  const Text(
                    'UET LAHORE • CAMPUS PORTAL',
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 9.5,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 0.5,
                      color: AppColors.primary,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.calendar_month_outlined, size: 22),
            tooltip: 'Campus Calendar & Deadlines',
            onPressed: () => context.push('/calendar'),
          ),
          IconButton(
            icon: const Icon(Icons.forum_outlined, size: 21),
            tooltip: 'Committee Groups',
            onPressed: () => context.push('/groups'),
          ),
          const SizedBox(width: 4),
        ],
      ),
      floatingActionButton: isSocietyAdmin
          ? PopupMenuButton<String>(
              offset: const Offset(0, -110),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              onSelected: (val) {
                if (val == 'post') {
                  context.push('/posts/create');
                } else if (val == 'event') {
                  context.push('/events/create');
                }
              },
              itemBuilder: (ctx) => [
                const PopupMenuItem(
                  value: 'post',
                  child: Row(
                    children: [
                      Icon(Icons.campaign_outlined, color: AppColors.primary),
                      SizedBox(width: 10),
                      Text('Publish Announcement', style: TextStyle(fontWeight: FontWeight.w600)),
                    ],
                  ),
                ),
                const PopupMenuItem(
                  value: 'event',
                  child: Row(
                    children: [
                      Icon(Icons.event_outlined, color: AppColors.primary),
                      SizedBox(width: 10),
                      Text('Host Campus Event', style: TextStyle(fontWeight: FontWeight.w600)),
                    ],
                  ),
                ),
              ],
              child: Container(
                height: 52,
                padding: const EdgeInsets.symmetric(horizontal: 18),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [AppColors.primary, AppColors.accent],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(26),
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.primary.withValues(alpha: 0.30),
                      blurRadius: 14,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.add_rounded, color: Colors.white),
                    SizedBox(width: 6),
                    Text(
                      'Create',
                      style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 14.5),
                    ),
                  ],
                ),
              ),
            )
          : null,
      body: PullToRefreshWrapper(
        onRefresh: () async {
          ref.invalidate(followedFeedProvider);
          ref.invalidate(publicFeedProvider);
          ref.invalidate(eventsListProvider);
        },
        child: CustomScrollView(
          slivers: [
            // Soft Offline / Local Preview Banner when Supabase host is unreachable
            if (SupabaseConfig.isBackendUnreachable)
              SliverToBoxAdapter(
                child: Container(
                  margin: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                  decoration: BoxDecoration(
                    color: AppColors.warningSoft,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.warning.withValues(alpha: 0.35)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.cloud_off_rounded, size: 16, color: AppColors.warning),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Showing cached campus preview — cloud backend is currently unreachable.',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: Colors.amber.shade900,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

            // Airy Light Welcome Hero Card
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
                child: Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: isDark
                          ? [AppColors.darkCard, AppColors.primaryContainerDark]
                          : [const Color(0xFFFFFFFF), const Color(0xFFEAF7F4)],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(
                      color: isDark
                          ? AppColors.darkBorder
                          : AppColors.primary.withValues(alpha: 0.16),
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.primary.withValues(alpha: isDark ? 0.12 : 0.06),
                        blurRadius: 18,
                        offset: const Offset(0, 6),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: AppColors.primaryContainer,
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(color: AppColors.primary.withValues(alpha: 0.18)),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  width: 6,
                                  height: 6,
                                  decoration: const BoxDecoration(
                                    color: AppColors.accent,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                                const SizedBox(width: 6),
                                Text(
                                  user != null && !user.isGuest
                                      ? (user.rollNumber ?? 'Verified Student')
                                      : 'Guest Explorer',
                                  style: const TextStyle(
                                    color: AppColors.primaryDark,
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const Spacer(),
                          InkWell(
                            borderRadius: BorderRadius.circular(10),
                            onTap: () => context.go('/societies'),
                            child: const Padding(
                              padding: EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.explore_outlined, size: 15, color: AppColors.primary),
                                  SizedBox(width: 4),
                                  Text(
                                    'Explore',
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.primary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Text(
                        user != null && !user.isGuest
                            ? 'Hello, ${user.fullName?.split(" ").first ?? "Student"} 👋'
                            : 'Discover UET Campus Life',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: isDark ? AppColors.darkTextPrimary : AppColors.lightTextPrimary,
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.4,
                        ),
                      ),
                      const SizedBox(height: 5),
                      Text(
                        user != null && !user.isGuest
                            ? 'Stay updated with official bulletins, hackathons, and recruitment drives from your societies.'
                            : 'Browse official society bulletins, flagship events, and open executive recruitments.',
                        style: TextStyle(
                          color: isDark ? AppColors.darkTextSecondary : AppColors.lightTextSecondary,
                          fontSize: 13,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),

            // UPCOMING EVENTS SECTION
            SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 6, 12, 8),
                    child: Row(
                      children: [
                        const Expanded(
                          child: Text(
                            'Upcoming Events',
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 16,
                              letterSpacing: -0.2,
                            ),
                          ),
                        ),
                        TextButton(
                          onPressed: () => context.push('/calendar'),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                'See Calendar',
                                style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                              ),
                              SizedBox(width: 2),
                              Icon(Icons.chevron_right_rounded, size: 17),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  SizedBox(
                    height: 336,
                    child: eventsAsync.when(
                      loading: () => ListView(
                        scrollDirection: Axis.horizontal,
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        children: const [
                          SkeletonBox(width: 292, height: 318, borderRadius: 18),
                          SizedBox(width: 14),
                          SkeletonBox(width: 292, height: 318, borderRadius: 18),
                        ],
                      ),
                      error: (err, _) => Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        child: Text(
                          'Unable to load events right now.',
                          style: TextStyle(fontSize: 12.5, color: Colors.grey.shade600),
                        ),
                      ),
                      data: (events) {
                        if (events.isEmpty) {
                          return const Center(
                            child: Text(
                              'No upcoming events scheduled right now.',
                              style: TextStyle(color: AppColors.lightTextMuted, fontSize: 13),
                            ),
                          );
                        }
                        return ListView.builder(
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          scrollDirection: Axis.horizontal,
                          itemCount: events.length,
                          itemBuilder: (context, index) {
                            return EventCard(event: events[index]);
                          },
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 10),
                ],
              ),
            ),

            // Segmented Feed Tabs (Following vs Discover All)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                child: Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    color: isDark ? AppColors.darkSurface : const Color(0xFFEAF0EE),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: _FeedSegmentButton(
                          label: 'Following Feed',
                          icon: Icons.favorite_outline_rounded,
                          selected: feedTab == 0,
                          onTap: () => ref.read(feedTabFilterProvider.notifier).state = 0,
                        ),
                      ),
                      Expanded(
                        child: _FeedSegmentButton(
                          label: 'Discover All',
                          icon: Icons.public_rounded,
                          selected: feedTab == 1,
                          onTap: () => ref.read(feedTabFilterProvider.notifier).state = 1,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),

            // POSTS LIST
            postsAsync.when(
              loading: () => SliverList(
                delegate: SliverChildListDelegate(const [
                  SkeletonCardLoader(),
                  SkeletonCardLoader(),
                ]),
              ),
              error: (err, _) => SliverToBoxAdapter(
                child: ErrorStateView(
                  message: err.toString(),
                  onRetry: () {
                    ref.invalidate(followedFeedProvider);
                    ref.invalidate(publicFeedProvider);
                  },
                ),
              ),
              data: (posts) {
                if (posts.isEmpty) {
                  return SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 40),
                      child: EmptyStateView(
                        icon: Icons.feed_outlined,
                        title: feedTab == 0 ? 'No Followed Society Posts' : 'No Announcements Found',
                        description: feedTab == 0
                            ? 'Follow societies from the directory to see their updates here.'
                            : 'No announcements published yet.',
                        actionLabel: feedTab == 0 ? 'Browse Societies' : null,
                        onAction: feedTab == 0 ? () => context.go('/societies') : null,
                      ),
                    ),
                  );
                }

                return SliverList(
                  delegate: SliverChildBuilderDelegate(
                    (context, index) => PostCard(post: posts[index]),
                    childCount: posts.length,
                  ),
                );
              },
            ),

            const SliverToBoxAdapter(
              child: SizedBox(height: 88),
            ),
          ],
        ),
      ),
    );
  }
}

class _FeedSegmentButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  const _FeedSegmentButton({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: selected ? Colors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(11),
          boxShadow: selected
              ? [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.06),
                    blurRadius: 8,
                    offset: const Offset(0, 2),
                  ),
                ]
              : null,
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 16,
              color: selected ? AppColors.primary : AppColors.lightTextMuted,
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
                color: selected ? AppColors.lightTextPrimary : AppColors.lightTextMuted,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
