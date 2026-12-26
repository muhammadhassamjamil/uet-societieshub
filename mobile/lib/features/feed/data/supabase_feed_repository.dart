import 'dart:math';
import 'dart:typed_data';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/local/local_data_store.dart';
import '../../../../core/utils/app_logger.dart';
import '../../../../core/utils/network_resilience.dart';
import '../domain/models/post_model.dart';
import '../domain/models/comment_model.dart';
import '../domain/models/event_model.dart';
import '../domain/models/event_registration_model.dart';
import '../domain/repositories/feed_repository.dart';

class SupabaseFeedRepository implements FeedRepository {
  final SupabaseClient _client;

  SupabaseFeedRepository(this._client);

  @override
  Future<List<PostModel>> getFollowedFeed() async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        return await getPublicFeed();
      }

      // 1. Get followed society IDs
      final follows = await _client
          .from('follows')
          .select('society_id')
          .eq('user_id', user.id);

      final followedIds = (follows as List<dynamic>)
          .map((f) => f['society_id'] as String)
          .toList();

      if (followedIds.isEmpty) {
        // Fallback to general feed if user hasn't followed any society yet
        return await getPublicFeed();
      }

      // 2. Fetch posts from followed societies (Newest first, pinned on top)
      final response = await _client
          .from('posts')
          .select('*, societies(name, logo_url), profiles(full_name), post_likes(user_id), post_comments(id)')
          .inFilter('society_id', followedIds)
          .order('is_pinned', ascending: false)
          .order('created_at', ascending: false);

      return (response as List<dynamic>)
          .map((row) => PostModel.fromJson(row as Map<String, dynamic>, currentUserId: user.id))
          .toList();
    } catch (e) {
      AppLogger.error('Failed to get followed feed', e);
      if (isNetworkOrHandshakeError(e)) {
        return LocalDataStore().getFollowedFeed();
      }
      throw ServerFailure('Could not load feed: ${e.toString()}');
    }
  }

  @override
  Future<List<PostModel>> getPublicFeed() async {
    try {
      final user = _client.auth.currentUser;

      final response = await _client
          .from('posts')
          .select('*, societies(name, logo_url), profiles(full_name), post_likes(user_id), post_comments(id)')
          .order('is_pinned', ascending: false)
          .order('created_at', ascending: false);

      return (response as List<dynamic>)
          .map((row) => PostModel.fromJson(row as Map<String, dynamic>, currentUserId: user?.id))
          .toList();
    } catch (e) {
      AppLogger.error('Failed to get public feed', e);
      if (isNetworkOrHandshakeError(e)) {
        return LocalDataStore().getPublicFeed();
      }
      throw ServerFailure('Could not load posts: ${e.toString()}');
    }
  }

  @override
  Future<List<EventModel>> getEvents() async {
    try {
      final user = _client.auth.currentUser;

      final response = await _client
          .from('events')
          .select('*, societies(name, logo_url), event_interests(user_id)')
          .order('start_time', ascending: true);

      final rows = (response as List<dynamic>).cast<Map<String, dynamic>>();
      final eventIds = rows.map((r) => r['id'] as String).toList();

      // Safely fetch current user's own registrations (only when authenticated)
      final registeredIds = <String>{};
      if (user != null) {
        try {
          final regResp = await _client
              .from('event_registrations')
              .select('event_id')
              .eq('user_id', user.id)
              .eq('status', 'registered');
          for (final row in (regResp as List<dynamic>)) {
            registeredIds.add(row['event_id'] as String);
          }
        } catch (e) {
          AppLogger.warn('event_registrations lookup skipped: $e');
        }
      }

      // Safely fetch aggregate counts via SECURITY DEFINER RPC (no PII)
      final countMap = <String, int>{};
      if (eventIds.isNotEmpty) {
        try {
          final countsResp = await _client.rpc(
            'get_event_registration_counts',
            params: {'p_event_ids': eventIds},
          );
          if (countsResp is List) {
            for (final row in countsResp) {
              final map = row as Map<String, dynamic>;
              countMap[map['event_id'] as String] = (map['registration_count'] as num?)?.toInt() ?? 0;
            }
          }
        } catch (e) {
          AppLogger.warn('get_event_registration_counts RPC skipped: $e');
        }
      }

      return rows.map((row) {
        final id = row['id'] as String;
        return EventModel.fromJson(
          row,
          currentUserId: user?.id,
          isRegisteredOverride: registeredIds.contains(id),
          registrationCountOverride: countMap[id] ?? 0,
        );
      }).toList();
    } catch (e) {
      AppLogger.error('Failed to load events', e);
      if (isNetworkOrHandshakeError(e)) {
        return LocalDataStore().getEvents();
      }
      throw ServerFailure('Could not load events: ${e.toString()}');
    }
  }

  @override
  Future<PostModel> createPost({
    required String societyId,
    required String title,
    required String content,
    List<String> mediaUrls = const [],
    bool isPublic = true,
    bool isPinned = false,
  }) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        throw const AuthFailure('Login required to publish posts.');
      }

      AppLogger.info('Publishing post for society: $societyId');
      final response = await _client
          .from('posts')
          .insert({
            'society_id': societyId,
            'author_id': user.id,
            'title': title.trim(),
            'content': content.trim(),
            'media_urls': mediaUrls,
            'is_public': isPublic,
            'is_pinned': isPinned,
          })
          .select('*, societies(name, logo_url), profiles(full_name), post_likes(user_id), post_comments(id)')
          .single();

      return PostModel.fromJson(response, currentUserId: user.id);
    } catch (e) {
      AppLogger.error('Error creating post', e);
      throw ServerFailure('Could not create post: ${e.toString()}');
    }
  }

  @override
  Future<void> updatePost(PostModel post) async {
    try {
      AppLogger.info('Updating post: ${post.id}');
      await _client.from('posts').update({
        'title': post.title.trim(),
        'content': post.content.trim(),
        'media_urls': post.mediaUrls,
        'is_public': post.isPublic,
        'is_pinned': post.isPinned,
        'updated_at': DateTime.now().toUtc().toIso8601String(),
      }).eq('id', post.id);
    } catch (e) {
      AppLogger.error('Error updating post', e);
      throw ServerFailure('Could not update post: ${e.toString()}');
    }
  }

  @override
  Future<void> deletePost(String postId) async {
    try {
      AppLogger.info('Deleting post: $postId');
      await _client.from('posts').delete().eq('id', postId);
    } catch (e) {
      AppLogger.error('Error deleting post', e);
      throw ServerFailure('Could not delete post: ${e.toString()}');
    }
  }

  @override
  Future<void> togglePinPost(String postId, bool currentPinned) async {
    try {
      AppLogger.info('Toggling pin for post: $postId');
      await _client
          .from('posts')
          .update({'is_pinned': !currentPinned})
          .eq('id', postId);
    } catch (e) {
      AppLogger.error('Error toggling pin', e);
      throw ServerFailure('Could not update pin state.');
    }
  }

  @override
  Future<void> toggleLikePost(String postId, bool currentlyLiked) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        throw const AuthFailure('Login required to like posts.');
      }

      if (currentlyLiked) {
        await _client
            .from('post_likes')
            .delete()
            .eq('post_id', postId)
            .eq('user_id', user.id);
      } else {
        await _client.from('post_likes').insert({
          'post_id': postId,
          'user_id': user.id,
        });
      }
    } catch (e) {
      AppLogger.error('Error toggling post like', e);
      throw ServerFailure('Could not update like state.');
    }
  }

  @override
  Future<List<CommentModel>> getComments(String postId) async {
    try {
      AppLogger.info('Fetching comments for post: $postId');
      final response = await _client
          .from('post_comments')
          .select('*, profiles(full_name, roll_number, avatar_url)')
          .eq('post_id', postId)
          .order('created_at', ascending: true);

      return (response as List<dynamic>)
          .map((row) => CommentModel.fromJson(row as Map<String, dynamic>))
          .toList();
    } catch (e) {
      AppLogger.error('Error fetching comments', e);
      if (isNetworkOrHandshakeError(e)) {
        return LocalDataStore().getComments(postId);
      }
      throw ServerFailure('Could not load comments.');
    }
  }

  @override
  Future<CommentModel> addComment(String postId, String content) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        throw const AuthFailure('Login required to post comments.');
      }

      AppLogger.info('Adding comment to post: $postId');
      final response = await _client
          .from('post_comments')
          .insert({
            'post_id': postId,
            'user_id': user.id,
            'content': content.trim(),
          })
          .select('*, profiles(full_name, roll_number, avatar_url)')
          .single();

      return CommentModel.fromJson(response);
    } catch (e) {
      AppLogger.error('Error adding comment', e);
      throw ServerFailure('Could not submit comment: ${e.toString()}');
    }
  }

  @override
  Future<void> toggleEventInterest(String eventId, bool currentlyInterested) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        throw const AuthFailure('Login required to express interest in events.');
      }

      if (currentlyInterested) {
        await _client
            .from('event_interests')
            .delete()
            .eq('event_id', eventId)
            .eq('user_id', user.id);
      } else {
        await _client.from('event_interests').upsert(
          {
            'event_id': eventId,
            'user_id': user.id,
            'status': 'going',
          },
          onConflict: 'event_id,user_id',
        );
      }
    } catch (e) {
      AppLogger.error('Error toggling event interest', e);
      throw ServerFailure('Could not update event interest.');
    }
  }

  @override
  Future<EventRegistrationModel> registerForEvent({
    required String eventId,
    required String participationType,
    String? teamName,
    String? notes,
  }) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        throw const AuthFailure('Login required to register for events.');
      }

      final response = await _client
          .from('event_registrations')
          .upsert(
            {
              'event_id': eventId,
              'user_id': user.id,
              'participation_type': participationType,
              'team_name': participationType == 'team' ? teamName?.trim() : null,
              'notes': (notes != null && notes.trim().isNotEmpty) ? notes.trim() : null,
              'status': 'registered',
              'updated_at': DateTime.now().toUtc().toIso8601String(),
            },
            onConflict: 'event_id,user_id',
          )
          .select('*, profiles(full_name, roll_number, email, department, semester)')
          .single();

      // Sync event_interests so RSVP/Going matches across Web & Android
      try {
        await _client.from('event_interests').upsert(
          {
            'event_id': eventId,
            'user_id': user.id,
            'status': 'going',
          },
          onConflict: 'event_id,user_id',
        );
      } catch (e) {
        AppLogger.warn('Failed to sync event_interests after registration: $e');
      }

      return EventRegistrationModel.fromJson(response);
    } on PostgrestException catch (e) {
      AppLogger.error('PostgrestException registering for event', e);
      if (e.code == 'PGRST205') {
        throw const ServerFailure(
          'Event registrations table is not yet applied on Supabase. Run migration 20260101000013_event_registrations_and_fixes.sql.',
        );
      }
      throw ServerFailure(e.message);
    } catch (e) {
      AppLogger.error('Error registering for event', e);
      if (e is Failure) rethrow;
      throw ServerFailure('Could not register for event: ${e.toString()}');
    }
  }

  @override
  Future<void> cancelEventRegistration(String eventId) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        throw const AuthFailure('Login required.');
      }

      await _client
          .from('event_registrations')
          .delete()
          .eq('event_id', eventId)
          .eq('user_id', user.id);
    } catch (e) {
      AppLogger.error('Error cancelling event registration', e);
      throw ServerFailure('Could not cancel registration: ${e.toString()}');
    }
  }

  @override
  Future<EventRegistrationModel?> getMyEventRegistration(String eventId) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) return null;

      final response = await _client
          .from('event_registrations')
          .select('*, profiles(full_name, roll_number, email, department, semester)')
          .eq('event_id', eventId)
          .eq('user_id', user.id)
          .eq('status', 'registered')
          .maybeSingle();

      if (response == null) return null;
      return EventRegistrationModel.fromJson(response);
    } catch (e) {
      AppLogger.warn('getMyEventRegistration skipped: $e');
      return null;
    }
  }

  @override
  Future<List<EventRegistrationModel>> getEventRegistrations(String eventId) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        throw const AuthFailure('Login required to view event registrations.');
      }

      final response = await _client
          .from('event_registrations')
          .select('*, profiles(full_name, roll_number, email, department, semester)')
          .eq('event_id', eventId)
          .eq('status', 'registered')
          .order('created_at', ascending: false);

      return (response as List<dynamic>)
          .map((row) => EventRegistrationModel.fromJson(row as Map<String, dynamic>))
          .toList();
    } on PostgrestException catch (e) {
      AppLogger.error('PostgrestException loading event registrations', e);
      if (e.code == 'PGRST205') {
        throw const ServerFailure(
          'Event registrations table is missing in Supabase. Run migration 20260101000013_event_registrations_and_fixes.sql.',
        );
      }
      throw ServerFailure(e.message);
    } catch (e) {
      AppLogger.error('Error loading event registrations', e);
      if (e is Failure) rethrow;
      throw ServerFailure('Could not load event registrations: ${e.toString()}');
    }
  }

  @override
  Future<EventModel> createEvent({
    required String societyId,
    required String title,
    required String description,
    required String venue,
    required DateTime startTime,
    required DateTime endTime,
    String? bannerUrl,
    String? registrationLink,
    bool isPublic = true,
  }) async {
    try {
      final user = _client.auth.currentUser;
      if (user == null) {
        throw const AuthFailure('Login required to create events.');
      }

      AppLogger.info('Creating event for society: $societyId');
      final response = await _client
          .from('events')
          .insert({
            'society_id': societyId,
            'title': title.trim(),
            'description': description.trim(),
            'venue': venue.trim(),
            'start_time': startTime.toUtc().toIso8601String(),
            'end_time': endTime.toUtc().toIso8601String(),
            'banner_url': bannerUrl,
            'registration_link': registrationLink?.trim(),
            'is_public': isPublic,
          })
          .select('*, societies(name, logo_url), event_interests(user_id)')
          .single();

      return EventModel.fromJson(response, currentUserId: user.id);
    } catch (e) {
      AppLogger.error('Error creating event', e);
      throw ServerFailure('Could not create event: ${e.toString()}');
    }
  }

  @override
  Future<String> uploadPostMedia({
    required List<int> fileBytes,
    required String fileName,
    required String mimeType,
    required String societyId,
  }) async {
    try {
      // 1. Enforce 5 MB cap
      const maxBytes = 5 * 1024 * 1024;
      if (fileBytes.length > maxBytes) {
        throw const ValidationFailure('Media exceeds the 5 MB limit.');
      }

      // 2. MIME allowlist
      final allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowed.contains(mimeType.toLowerCase())) {
        throw const ValidationFailure('Only JPEG, PNG, or WebP images are allowed.');
      }

      // 3. Randomized path
      final ext = fileName.split('.').last.toLowerCase();
      final randomToken = Random().nextInt(9999999).toString().padLeft(7, '0');
      final path = '$societyId/${DateTime.now().millisecondsSinceEpoch}_$randomToken.$ext';

      await _client.storage.from('post-media').uploadBinary(
            path,
            Uint8List.fromList(fileBytes),
            fileOptions: FileOptions(
              contentType: mimeType,
              upsert: true,
            ),
          );

      return _client.storage.from('post-media').getPublicUrl(path);
    } on Failure {
      rethrow;
    } catch (e) {
      AppLogger.error('Error uploading post media', e);
      throw ServerFailure('Media upload failed: ${e.toString()}');
    }
  }
}
