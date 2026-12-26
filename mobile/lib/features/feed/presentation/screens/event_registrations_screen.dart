import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/error_state_view.dart';
import '../../../../core/widgets/pull_to_refresh_wrapper.dart';
import '../../../../core/widgets/skeleton_loader.dart';
import '../../domain/models/event_registration_model.dart';
import '../controllers/feed_controller.dart';

class EventRegistrationsScreen extends ConsumerStatefulWidget {
  final String eventId;
  final String eventTitle;

  const EventRegistrationsScreen({
    super.key,
    required this.eventId,
    this.eventTitle = 'Event Registrations',
  });

  @override
  ConsumerState<EventRegistrationsScreen> createState() => _EventRegistrationsScreenState();
}

class _EventRegistrationsScreenState extends ConsumerState<EventRegistrationsScreen> {
  String _searchQuery = '';
  String _typeFilter = 'all'; // 'all', 'individual', 'team'

  @override
  Widget build(BuildContext context) {
    final regsAsync = ref.watch(eventRegistrationsProvider(widget.eventId));

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Event Registrations', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            Text(
              widget.eventTitle,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 11.5, color: AppColors.primary, fontWeight: FontWeight.w600),
            ),
          ],
        ),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: () => context.pop(),
        ),
      ),
      body: PullToRefreshWrapper(
        onRefresh: () async {
          ref.invalidate(eventRegistrationsProvider(widget.eventId));
        },
        child: regsAsync.when(
          loading: () => const SkeletonListLoader(),
          error: (err, _) => ErrorStateView(
            message: err.toString().replaceFirst('ServerFailure: ', ''),
            onRetry: () => ref.invalidate(eventRegistrationsProvider(widget.eventId)),
          ),
          data: (regs) {
            final individualCount = regs.where((r) => !r.isTeam).length;
            final teamCount = regs.where((r) => r.isTeam).length;

            final filtered = regs.where((r) {
              if (_typeFilter == 'individual' && r.isTeam) return false;
              if (_typeFilter == 'team' && !r.isTeam) return false;
              final q = _searchQuery.trim().toLowerCase();
              if (q.isEmpty) return true;
              return r.studentName.toLowerCase().contains(q) ||
                  r.rollNumber.toLowerCase().contains(q) ||
                  r.email.toLowerCase().contains(q) ||
                  r.department.toLowerCase().contains(q) ||
                  (r.teamName ?? '').toLowerCase().contains(q);
            }).toList();

            return Column(
              children: [
                // Stats summary
                Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                  color: Colors.white,
                  child: Column(
                    children: [
                      Row(
                        children: [
                          _StatTile(
                            label: 'Total',
                            value: regs.length.toString(),
                            highlighted: true,
                          ),
                          const SizedBox(width: 10),
                          _StatTile(
                            label: 'Individual',
                            value: individualCount.toString(),
                          ),
                          const SizedBox(width: 10),
                          _StatTile(
                            label: 'Teams',
                            value: teamCount.toString(),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        onChanged: (v) => setState(() => _searchQuery = v),
                        decoration: const InputDecoration(
                          hintText: 'Search name, roll number, or team...',
                          prefixIcon: Icon(Icons.search_rounded, size: 20),
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          _FilterChip(
                            label: 'All (${regs.length})',
                            selected: _typeFilter == 'all',
                            onTap: () => setState(() => _typeFilter = 'all'),
                          ),
                          const SizedBox(width: 8),
                          _FilterChip(
                            label: 'Individual ($individualCount)',
                            selected: _typeFilter == 'individual',
                            onTap: () => setState(() => _typeFilter = 'individual'),
                          ),
                          const SizedBox(width: 8),
                          _FilterChip(
                            label: 'Team ($teamCount)',
                            selected: _typeFilter == 'team',
                            onTap: () => setState(() => _typeFilter = 'team'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),

                Expanded(
                  child: filtered.isEmpty
                      ? EmptyStateView(
                          icon: Icons.confirmation_number_outlined,
                          title: regs.isEmpty
                              ? 'No Registrations Yet'
                              : 'No Matching Registrations',
                          description: regs.isEmpty
                              ? 'Students who register for this event on Web or Android will appear here.'
                              : 'Try clearing your search or changing the participation filter.',
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: filtered.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 10),
                          itemBuilder: (context, index) => _RegistrationCard(reg: filtered[index]),
                        ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  final String label;
  final String value;
  final bool highlighted;

  const _StatTile({
    required this.label,
    required this.value,
    this.highlighted = false,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: highlighted ? AppColors.primaryContainer : AppColors.lightSurfaceMuted,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: highlighted ? AppColors.primary.withValues(alpha: 0.25) : AppColors.lightBorder,
          ),
        ),
        child: Column(
          children: [
            Text(
              value,
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: highlighted ? AppColors.primaryDark : AppColors.lightTextPrimary,
              ),
            ),
            Text(
              label,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: highlighted ? AppColors.primary : AppColors.lightTextSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FilterChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ChoiceChip(
      label: Text(label, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: selected ? Colors.white : AppColors.lightTextPrimary)),
      selected: selected,
      selectedColor: AppColors.primary,
      backgroundColor: AppColors.lightSurfaceMuted,
      onSelected: (_) => onTap(),
      visualDensity: VisualDensity.compact,
    );
  }
}

class _RegistrationCard extends StatelessWidget {
  final EventRegistrationModel reg;

  const _RegistrationCard({required this.reg});

  @override
  Widget build(BuildContext context) {
    final createdStr = DateFormat('MMM d, yyyy • h:mm a').format(reg.createdAt);

    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                CircleAvatar(
                  radius: 20,
                  backgroundColor: AppColors.primaryContainer,
                  child: Text(
                    reg.studentName.isNotEmpty ? reg.studentName[0].toUpperCase() : 'S',
                    style: const TextStyle(color: AppColors.primaryDark, fontWeight: FontWeight.w800),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        reg.studentName,
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                      ),
                      Text(
                        '${reg.rollNumber} • ${reg.department} (Sem ${reg.semester})',
                        style: const TextStyle(fontSize: 11.5, color: AppColors.primary, fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: reg.isTeam ? Colors.indigo.shade50 : AppColors.primaryContainer,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    reg.isTeam ? 'TEAM' : 'INDIVIDUAL',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      color: reg.isTeam ? Colors.indigo.shade800 : AppColors.primaryDark,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (reg.email.isNotEmpty)
              Row(
                children: [
                  const Icon(Icons.email_outlined, size: 13.5, color: AppColors.lightTextMuted),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(reg.email, style: const TextStyle(fontSize: 11.5, color: AppColors.lightTextSecondary)),
                  ),
                ],
              ),
            const SizedBox(height: 3),
            Row(
              children: [
                const Icon(Icons.schedule_rounded, size: 13.5, color: AppColors.lightTextMuted),
                const SizedBox(width: 6),
                Text(createdStr, style: const TextStyle(fontSize: 11, color: AppColors.lightTextMuted)),
              ],
            ),
            if (reg.teamName != null && reg.teamName!.isNotEmpty) ...[
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(
                  color: Colors.indigo.shade50,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  'Team: ${reg.teamName}',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.indigo.shade900),
                ),
              ),
            ],
            if (reg.notes != null && reg.notes!.isNotEmpty) ...[
              const SizedBox(height: 6),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(
                  color: AppColors.lightSurfaceMuted,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  'Notes: ${reg.notes}',
                  style: const TextStyle(fontSize: 12, color: AppColors.lightTextSecondary),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
