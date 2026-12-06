import { supabase } from '../lib/supabase';
import { setForcedTheme } from './themes';

type Row = { forced_theme: string | null; force_active: boolean } | null;

const apply = (row: Row) =>
  setForcedTheme(row?.force_active ? row.forced_theme : null);

const fetchNow = async () => {
  const { data } = await supabase
    .from('site_settings')
    .select('forced_theme, force_active')
    .eq('id', 1)
    .maybeSingle();
  if (data) apply(data);
};

export const startThemeSync = () => {
  fetchNow();

  supabase
    .channel('site_settings_theme')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'site_settings' },
      (payload) => apply(payload.new as Row)
    )
    .subscribe();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') fetchNow();
  });
};
