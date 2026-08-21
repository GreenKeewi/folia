-- User's default Summary tab mode, chosen in /settings. New notes' Summary
-- tab opens to this mode. Same table/column pattern as
-- archive_retention_days in 20260819000100_create_user_settings.sql.
alter table public.user_settings
  add column if not exists default_summary_mode text not null default 'detail'
  constraint user_settings_default_summary_mode_check
    check (default_summary_mode in ('detail', 'short', 'explainer', 'study_guide'));
