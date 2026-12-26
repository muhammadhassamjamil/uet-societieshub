import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../auth/presentation/controllers/auth_controller.dart';
import '../../../navigation/presentation/screens/main_scaffold.dart';
import '../controllers/feed_controller.dart';
import '../../domain/models/event_model.dart';
import 'event_registration_sheet.dart';

class EventCard extends ConsumerWidget {
  final EventModel event;

  const EventCard({
    super.key,
    required this.event,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentUser = ref.watch(currentUserProvider);
    final adminSocieties = ref.watch(userAdminSocietiesProvider).value ?? [];
    final canManageEvent = (currentUser?.isSystemAdmin ?? false) ||
        adminSocieties.any((s) => s['id'] == event.societyId);

    final dateMonth = DateFormat('MMM').format(event.startTime).toUpperCase();
    final dateDay = DateFormat('d').format(event.startTime);
    final timeRange =
        '${DateFormat('h:mm a').format(event.startTime)} - ${DateFormat('h:mm a').format(event.endTime)}';

    return Container(
      width: 292,
      margin: const EdgeInsets.only(right: 14, bottom: 8),
      decoration: BoxDecoration(
        color: AppColors.lightCard,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.lightBorder),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Banner Image & Badges
          ClipRRect(
            borderRadius: const BorderRadius.vertical(top: Radius.circular(17)),
            child: Stack(
              children: [
                event.bannerUrl != null
                    ? Image.network(
                        event.bannerUrl!,
                        height: 112,
                        width: double.infinity,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => _buildBannerPlaceholder(),
                      )
                    : _buildBannerPlaceholder(),
                Positioned(
                  top: 10,
                  left: 10,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(10),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.12),
                          blurRadius: 6,
                        ),
                      ],
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          dateMonth,
                          style: const TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primary,
                            letterSpacing: 0.5,
                          ),
                        ),
                        Text(
                          dateDay,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: AppColors.lightTextPrimary,
                            height: 1.05,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                Positioned(
                  top: 10,
                  right: 10,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.92),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      event.isPublic ? 'PUBLIC' : 'MEMBERS',
                      style: const TextStyle(
                        color: AppColors.primaryDark,
                        fontSize: 9.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.3,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Content Padding
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(13),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Society row
                      GestureDetector(
                        onTap: () => context.push('/societies/${event.societyId}'),
                        child: Row(
                          children: [
                            CircleAvatar(
                              radius: 10,
                              backgroundColor: AppColors.primaryContainer,
                              backgroundImage: event.societyLogo != null
                                  ? NetworkImage(event.societyLogo!)
                                  : null,
                              child: event.societyLogo == null
                                  ? const Icon(
                                      Icons.group_work_rounded,
                                      size: 12,
                                      color: AppColors.primary,
                                    )
                                  : null,
                            ),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                event.societyName,
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primary,
                                ),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 6),

                      // Title
                      Text(
                        event.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 14,
                          color: AppColors.lightTextPrimary,
                          letterSpacing: -0.2,
                        ),
                      ),
                      const SizedBox(height: 6),

                      // Venue
                      Row(
                        children: [
                          const Icon(
                            Icons.location_on_outlined,
                            size: 13.5,
                            color: AppColors.lightTextMuted,
                          ),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              event.venue,
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.lightTextSecondary,
                              ),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),

                      // Time
                      Row(
                        children: [
                          const Icon(
                            Icons.access_time_rounded,
                            size: 13.5,
                            color: AppColors.lightTextMuted,
                          ),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              timeRange,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.lightTextSecondary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),

                  // Actions: Register, Interested & (Manager) Registrations
                  Column(
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: ElevatedButton.icon(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: event.isRegistered
                                    ? AppColors.primaryContainer
                                    : AppColors.primary,
                                foregroundColor: event.isRegistered
                                    ? AppColors.primaryDark
                                    : Colors.white,
                                elevation: 0,
                                minimumSize: const Size(0, 34),
                                padding: const EdgeInsets.symmetric(horizontal: 8),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                              icon: Icon(
                                event.isRegistered
                                    ? Icons.verified_rounded
                                    : Icons.confirmation_number_outlined,
                                size: 14,
                              ),
                              label: Text(
                                event.isRegistered ? 'Registered' : 'Register',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              onPressed: () {
                                if (currentUser == null || currentUser.isGuest) {
                                  MainScaffold.promptGuestLogin(context, 'register for this event');
                                } else {
                                  showEventRegistrationSheet(context, event);
                                }
                              },
                            ),
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(
                                backgroundColor: event.isInterested
                                    ? AppColors.primaryContainer
                                    : AppColors.lightSurfaceMuted,
                                foregroundColor: event.isInterested
                                    ? AppColors.primaryDark
                                    : AppColors.lightTextPrimary,
                                side: BorderSide(
                                  color: event.isInterested
                                      ? AppColors.primary.withValues(alpha: 0.45)
                                      : AppColors.lightBorder,
                                ),
                                minimumSize: const Size(0, 34),
                                padding: const EdgeInsets.symmetric(horizontal: 8),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                              icon: Icon(
                                event.isInterested
                                    ? Icons.check_circle_rounded
                                    : Icons.star_outline_rounded,
                                size: 14,
                                color: event.isInterested
                                    ? AppColors.primary
                                    : AppColors.lightTextMuted,
                              ),
                              label: Text(
                                event.isInterested
                                    ? 'Going (${event.interestedCount})'
                                    : 'Interested (${event.interestedCount})',
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              onPressed: () {
                                if (currentUser == null || currentUser.isGuest) {
                                  MainScaffold.promptGuestLogin(context, 'RSVP as interested');
                                } else {
                                  ref
                                      .read(feedActionControllerProvider.notifier)
                                      .toggleEventInterest(event.id, event.isInterested);
                                }
                              },
                            ),
                          ),
                        ],
                      ),
                      if (canManageEvent || event.registrationLink != null) ...[
                        const SizedBox(height: 6),
                        Row(
                          children: [
                            if (canManageEvent)
                              Expanded(
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(8),
                                  onTap: () => context.push(
                                    '/events/${event.id}/registrations',
                                    extra: event.title,
                                  ),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 8),
                                    decoration: BoxDecoration(
                                      color: Colors.indigo.shade50,
                                      borderRadius: BorderRadius.circular(8),
                                      border: Border.all(color: Colors.indigo.shade100),
                                    ),
                                    child: Row(
                                      mainAxisAlignment: MainAxisAlignment.center,
                                      children: [
                                        Icon(Icons.people_alt_outlined, size: 13, color: Colors.indigo.shade800),
                                        const SizedBox(width: 5),
                                        Text(
                                          'Registrations (${event.registrationCount})',
                                          style: TextStyle(
                                            fontSize: 10.5,
                                            fontWeight: FontWeight.w700,
                                            color: Colors.indigo.shade800,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            if (canManageEvent && event.registrationLink != null)
                              const SizedBox(width: 6),
                            if (event.registrationLink != null)
                              InkWell(
                                borderRadius: BorderRadius.circular(8),
                                onTap: () async {
                                  await Clipboard.setData(ClipboardData(text: event.registrationLink!));
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(
                                        content: Text('External link copied: ${event.registrationLink}'),
                                      ),
                                    );
                                  }
                                },
                                child: Container(
                                  padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 8),
                                  decoration: BoxDecoration(
                                    color: AppColors.lightSurfaceMuted,
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: AppColors.lightBorder),
                                  ),
                                  child: const Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(Icons.link_rounded, size: 13, color: AppColors.primary),
                                      SizedBox(width: 4),
                                      Text(
                                        'Link',
                                        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.primary),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBannerPlaceholder() {
    return Container(
      height: 112,
      width: double.infinity,
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFFD7F2EC), Color(0xFFECFDF5)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Center(
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.75),
            shape: BoxShape.circle,
          ),
          child: const Icon(
            Icons.event_available_rounded,
            size: 30,
            color: AppColors.primary,
          ),
        ),
      ),
    );
  }
}
