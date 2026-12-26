/// Centralized network error and TLS handshake exception detector.
/// Detects when cloud network calls fail due to carrier filtering, TLS termination,
/// DNS failures, paused/unreachable Supabase projects, or offline state,
/// allowing graceful fallback to local data.
bool isNetworkOrHandshakeError(dynamic e) {
  if (e == null) return false;
  final str = e.toString().toLowerCase();
  return str.contains('handshake') ||
      str.contains('connection terminated') ||
      str.contains('socketexception') ||
      str.contains('failed host lookup') ||
      str.contains('no address associated') ||
      str.contains('could not resolve host') ||
      str.contains('connection refused') ||
      str.contains('clientexception') ||
      str.contains('failed to fetch') ||
      str.contains('timeout') ||
      str.contains('timed out') ||
      str.contains('errno = 7') ||
      str.contains('errno = 104') ||
      str.contains('network is unreachable') ||
      str.contains('software caused connection abort') ||
      str.contains('connection reset') ||
      str.contains('connection closed') ||
      str.contains('xmlhttprequest') ||
      str.contains('os error') ||
      str.contains('http error') ||
      str.contains('503') ||
      str.contains('502') ||
      str.contains('504') ||
      str.contains('pgrst');
}
