class EventModel {
  final String id;
  final String societyId;
  final String title;
  final String description;
  final String venue;
  final DateTime startTime;
  final DateTime endTime;
  final String? bannerUrl;
  final String? registrationLink;
  final bool isPublic;
  final String societyName;
  final String? societyLogo;
  final int interestedCount;
  final bool isInterested;
  final bool isRegistered;
  final int registrationCount;

  const EventModel({
    required this.id,
    required this.societyId,
    required this.title,
    required this.description,
    required this.venue,
    required this.startTime,
    required this.endTime,
    this.bannerUrl,
    this.registrationLink,
    this.isPublic = true,
    this.societyName = 'UET Society',
    this.societyLogo,
    this.interestedCount = 0,
    this.isInterested = false,
    this.isRegistered = false,
    this.registrationCount = 0,
  });

  factory EventModel.fromJson(
    Map<String, dynamic> json, {
    String? currentUserId,
    int? registrationCountOverride,
    bool? isRegisteredOverride,
  }) {
    final society = json['societies'] as Map<String, dynamic>? ?? {};
    final interests = (json['event_interests'] as List<dynamic>?) ?? [];
    final registrations = (json['event_registrations'] as List<dynamic>?) ?? [];

    final isInterested = currentUserId != null &&
        interests.any((i) => i['user_id'] == currentUserId);

    final isRegistered = isRegisteredOverride ??
        (currentUserId != null &&
            registrations.any(
              (r) =>
                  r['user_id'] == currentUserId &&
                  (r['status'] == null || r['status'] == 'registered'),
            ));

    return EventModel(
      id: json['id'] as String,
      societyId: json['society_id'] as String,
      title: json['title'] as String? ?? '',
      description: json['description'] as String? ?? '',
      venue: json['venue'] as String? ?? 'UET Lahore',
      startTime: DateTime.tryParse(json['start_time'] as String? ?? '') ?? DateTime.now(),
      endTime: DateTime.tryParse(json['end_time'] as String? ?? '') ?? DateTime.now(),
      bannerUrl: json['banner_url'] as String?,
      registrationLink: json['registration_link'] as String?,
      isPublic: json['is_public'] != false,
      societyName: society['name'] as String? ?? 'UET Society',
      societyLogo: society['logo_url'] as String?,
      interestedCount: interests.length,
      isInterested: isInterested,
      isRegistered: isRegistered,
      registrationCount: registrationCountOverride ??
          registrations.where((r) => r['status'] == null || r['status'] == 'registered').length,
    );
  }

  EventModel copyWith({
    String? title,
    String? description,
    String? venue,
    DateTime? startTime,
    DateTime? endTime,
    String? bannerUrl,
    String? registrationLink,
    bool? isPublic,
    int? interestedCount,
    bool? isInterested,
    bool? isRegistered,
    int? registrationCount,
  }) {
    return EventModel(
      id: id,
      societyId: societyId,
      title: title ?? this.title,
      description: description ?? this.description,
      venue: venue ?? this.venue,
      startTime: startTime ?? this.startTime,
      endTime: endTime ?? this.endTime,
      bannerUrl: bannerUrl ?? this.bannerUrl,
      registrationLink: registrationLink ?? this.registrationLink,
      isPublic: isPublic ?? this.isPublic,
      societyName: societyName,
      societyLogo: societyLogo,
      interestedCount: interestedCount ?? this.interestedCount,
      isInterested: isInterested ?? this.isInterested,
      isRegistered: isRegistered ?? this.isRegistered,
      registrationCount: registrationCount ?? this.registrationCount,
    );
  }
}
