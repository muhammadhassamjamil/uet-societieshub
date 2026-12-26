class EventRegistrationModel {
  final String id;
  final String eventId;
  final String userId;
  final String participationType; // 'individual' or 'team'
  final String? teamName;
  final String? notes;
  final String status; // 'registered' or 'cancelled'
  final DateTime createdAt;
  final DateTime updatedAt;
  final String studentName;
  final String rollNumber;
  final String email;
  final String department;
  final int semester;

  const EventRegistrationModel({
    required this.id,
    required this.eventId,
    required this.userId,
    this.participationType = 'individual',
    this.teamName,
    this.notes,
    this.status = 'registered',
    required this.createdAt,
    required this.updatedAt,
    this.studentName = 'UET Student',
    this.rollNumber = 'N/A',
    this.email = '',
    this.department = 'Engineering',
    this.semester = 1,
  });

  bool get isTeam => participationType == 'team';
  bool get isActive => status == 'registered';

  factory EventRegistrationModel.fromJson(Map<String, dynamic> json) {
    final profile = (json['profiles'] as Map<String, dynamic>?) ??
        (json['user'] as Map<String, dynamic>?) ??
        {};

    return EventRegistrationModel(
      id: json['id'] as String? ?? '',
      eventId: json['event_id'] as String? ?? '',
      userId: json['user_id'] as String? ?? '',
      participationType: json['participation_type'] as String? ?? 'individual',
      teamName: json['team_name'] as String?,
      notes: json['notes'] as String?,
      status: json['status'] as String? ?? 'registered',
      createdAt: DateTime.tryParse(json['created_at'] as String? ?? '') ?? DateTime.now(),
      updatedAt: DateTime.tryParse(json['updated_at'] as String? ?? '') ?? DateTime.now(),
      studentName: profile['full_name'] as String? ?? 'UET Student',
      rollNumber: profile['roll_number'] as String? ?? 'N/A',
      email: profile['email'] as String? ?? '',
      department: profile['department'] as String? ?? 'Engineering',
      semester: (profile['semester'] as num?)?.toInt() ?? 1,
    );
  }
}
