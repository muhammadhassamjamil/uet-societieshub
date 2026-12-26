/// Environment configuration constants.
/// In production, compile with:
/// flutter run --dart-define=SUPABASE_URL=... --dart-define=SUPABASE_ANON_KEY=...
class EnvConfig {
  static const String supabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://bzakcrymazlkyoiphebc.supabase.co',
  );

  static const String supabaseAnonKey = String.fromEnvironment(
    'SUPABASE_ANON_KEY',
    defaultValue: 'sb_publishable_fhLFQHQoSDN6adMEGg77Lg_a7Aj6fOk',
  );

  static const String appName = 'UET Societies Hub';
  static const String uetEmailDomain = '@uet.edu.pk';
  static const String uetStudentEmailDomain = '@student.uet.edu.pk';
  static const List<String> validEmailDomains = ['@uet.edu.pk', '@student.uet.edu.pk'];
}
