-- Recall v4: Telegram bio on connected cards (photo already lives in people.avatar_url).
alter table people add column if not exists bio text;
