import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../auth/presentation/controllers/auth_controller.dart';
import '../../domain/models/event_model.dart';
import '../controllers/feed_controller.dart';

Future<void> showEventRegistrationSheet(BuildContext context, EventModel event) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (ctx) => _EventRegistrationSheet(event: event),
  );
}

class _EventRegistrationSheet extends ConsumerStatefulWidget {
  final EventModel event;

  const _EventRegistrationSheet({required this.event});

  @override
  ConsumerState<_EventRegistrationSheet> createState() => _EventRegistrationSheetState();
}

class _EventRegistrationSheetState extends ConsumerState<_EventRegistrationSheet> {
  final _formKey = GlobalKey<FormState>();
  final _teamController = TextEditingController();
  final _notesController = TextEditingController();

  String _participationType = 'individual';
  bool _hasExisting = false;
  bool _loadedExisting = false;
  bool _submitting = false;
  bool _cancelling = false;
  bool _success = false;
  String? _errorMsg;

  @override
  void initState() {
    super.initState();
    _loadExisting();
  }

  Future<void> _loadExisting() async {
    final existing = await ref.read(feedRepositoryProvider).getMyEventRegistration(widget.event.id);
    if (!mounted) return;
    setState(() {
      if (existing != null) {
        _hasExisting = true;
        _participationType = existing.isTeam ? 'team' : 'individual';
        _teamController.text = existing.teamName ?? '';
        _notesController.text = existing.notes ?? '';
      }
      _loadedExisting = true;
    });
  }

  @override
  void dispose() {
    _teamController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _errorMsg = null;
    });

    final ok = await ref.read(feedActionControllerProvider.notifier).registerForEvent(
          eventId: widget.event.id,
          participationType: _participationType,
          teamName: _participationType == 'team' ? _teamController.text.trim() : null,
          notes: _notesController.text.trim().isEmpty ? null : _notesController.text.trim(),
        );

    if (!mounted) return;
    if (ok) {
      setState(() {
        _submitting = false;
        _success = true;
      });
    } else {
      final err = ref.read(feedActionControllerProvider).errorMessage;
      setState(() {
        _submitting = false;
        _errorMsg = (err ?? 'Registration failed. Please try again.').replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _handleCancel() async {
    setState(() {
      _cancelling = true;
      _errorMsg = null;
    });

    final ok = await ref.read(feedActionControllerProvider.notifier).cancelEventRegistration(widget.event.id);
    if (!mounted) return;
    if (ok) {
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Registration cancelled for ${widget.event.title}.')),
      );
    } else {
      final err = ref.read(feedActionControllerProvider).errorMessage;
      setState(() {
        _cancelling = false;
        _errorMsg = err ?? 'Could not cancel registration.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserProvider);
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final dateStr = DateFormat('EEE, MMM d, yyyy • h:mm a').format(widget.event.startTime);

    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
        child: SingleChildScrollView(
          child: _success ? _buildSuccess(context) : _buildForm(context, user?.fullName, user?.rollNumber, dateStr),
        ),
      ),
    );
  }

  Widget _buildSuccess(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        _dragHandle(),
        const SizedBox(height: 16),
        Container(
          width: 68,
          height: 68,
          decoration: BoxDecoration(
            color: AppColors.primaryContainer,
            borderRadius: BorderRadius.circular(20),
          ),
          child: const Icon(Icons.check_circle_rounded, color: AppColors.primary, size: 40),
        ),
        const SizedBox(height: 16),
        const Text(
          'Your Seat is Reserved!',
          style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: AppColors.lightTextPrimary),
        ),
        const SizedBox(height: 8),
        Text(
          'Your $_participationType registration for "${widget.event.title}" has been saved and is now visible to ${widget.event.societyName}.',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 13.5, color: AppColors.lightTextSecondary, height: 1.45),
        ),
        const SizedBox(height: 22),
        SizedBox(
          width: double.infinity,
          child: ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Done & Return', style: TextStyle(fontWeight: FontWeight.w700)),
          ),
        ),
      ],
    );
  }

  Widget _buildForm(BuildContext context, String? fullName, String? rollNumber, String dateStr) {
    return Form(
      key: _formKey,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Center(child: _dragHandle()),
          const SizedBox(height: 14),
          Text(
            _hasExisting ? 'Update Event Registration' : 'Register for Event',
            style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: AppColors.lightTextPrimary),
          ),
          const SizedBox(height: 4),
          Text(
            '${widget.event.societyName} • ${widget.event.title}',
            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AppColors.primary),
          ),
          const SizedBox(height: 14),

          if (_errorMsg != null) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: Colors.red.shade50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: Colors.red.shade200),
              ),
              child: Text(
                _errorMsg!,
                style: TextStyle(fontSize: 12.5, color: Colors.red.shade800),
              ),
            ),
          ],

          // Event info card
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.lightSurfaceMuted,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppColors.lightBorder),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.access_time_rounded, size: 15, color: AppColors.primary),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(dateStr, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    const Icon(Icons.location_on_outlined, size: 15, color: AppColors.primary),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(widget.event.venue, style: const TextStyle(fontSize: 12, color: AppColors.lightTextSecondary)),
                    ),
                  ],
                ),
                const Divider(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Student', style: TextStyle(fontSize: 10.5, color: AppColors.lightTextMuted)),
                          Text(
                            fullName ?? 'UET Student',
                            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Roll Number', style: TextStyle(fontSize: 10.5, color: AppColors.lightTextMuted)),
                          Text(
                            rollNumber ?? 'N/A',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Participation Type toggle
          const Text(
            'Participation Type',
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.lightTextPrimary),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: _TypeOption(
                  label: 'Individual',
                  icon: Icons.person_outline_rounded,
                  selected: _participationType == 'individual',
                  onTap: () => setState(() => _participationType = 'individual'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _TypeOption(
                  label: 'Team Entry',
                  icon: Icons.groups_outlined,
                  selected: _participationType == 'team',
                  onTap: () => setState(() => _participationType = 'team'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),

          if (_participationType == 'team') ...[
            TextFormField(
              controller: _teamController,
              decoration: const InputDecoration(
                labelText: 'Team Name & Members\' Roll Numbers *',
                hintText: 'e.g. ByteBuilders (2025-CS-12, 2025-CS-45)',
                prefixIcon: Icon(Icons.group_add_outlined),
              ),
              validator: (val) {
                if (_participationType == 'team' && (val == null || val.trim().isEmpty)) {
                  return 'Please enter your team name and member roll numbers';
                }
                return null;
              },
            ),
            const SizedBox(height: 14),
          ],

          TextFormField(
            controller: _notesController,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: 'Special Requirements / Notes (Optional)',
              hintText: 'e.g. Power outlet for laptop, accessibility need',
              prefixIcon: Icon(Icons.sticky_note_2_outlined),
            ),
          ),
          const SizedBox(height: 20),

          Row(
            children: [
              if (_hasExisting) ...[
                TextButton.icon(
                  style: TextButton.styleFrom(foregroundColor: AppColors.error),
                  onPressed: (_cancelling || _submitting) ? null : _handleCancel,
                  icon: const Icon(Icons.delete_outline_rounded, size: 18),
                  label: Text(_cancelling ? 'Cancelling...' : 'Cancel Seat'),
                ),
                const SizedBox(width: 8),
              ],
              Expanded(
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: (!_loadedExisting || _submitting || _cancelling) ? null : _handleSubmit,
                  icon: _submitting
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                        )
                      : const Icon(Icons.confirmation_number_outlined, size: 18),
                  label: Text(
                    _submitting
                        ? 'Saving...'
                        : (_hasExisting ? 'Update Registration' : 'Confirm Registration'),
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _dragHandle() {
    return Container(
      width: 40,
      height: 4,
      decoration: BoxDecoration(
        color: Colors.grey.shade300,
        borderRadius: BorderRadius.circular(4),
      ),
    );
  }
}

class _TypeOption extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  const _TypeOption({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 11, horizontal: 12),
        decoration: BoxDecoration(
          color: selected ? AppColors.primaryContainer : Colors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? AppColors.primary : AppColors.lightBorder,
            width: selected ? 1.5 : 1,
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 17, color: selected ? AppColors.primaryDark : AppColors.lightTextMuted),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
                color: selected ? AppColors.primaryDark : AppColors.lightTextSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
