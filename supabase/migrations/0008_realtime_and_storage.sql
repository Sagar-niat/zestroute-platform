-- ============================================================================
-- 0008_realtime_and_storage.sql
-- Supabase Realtime publications & Storage buckets with strict policies
-- ============================================================================

-- Add operational tables to Supabase Realtime publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.order_status_history;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_assignments;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_locations;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.refunds;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurants;
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Storage Buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('menu-media', 'menu-media', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('review-media', 'review-media', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('kyc-documents', 'kyc-documents', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('invoices', 'invoices', false, 5242880, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- Storage Policies (Include SELECT + INSERT + UPDATE for upsert support)
CREATE POLICY "public_read_menu_review_media" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('menu-media', 'review-media'));

CREATE POLICY "auth_upload_menu_review_media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('menu-media', 'review-media') AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "auth_update_menu_review_media" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id IN ('menu-media', 'review-media') AND (storage.foldername(name))[1] = (select auth.uid())::text)
  WITH CHECK (bucket_id IN ('menu-media', 'review-media') AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "kyc_docs_own_or_admin_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'kyc-documents' AND ((storage.foldername(name))[1] = (select auth.uid())::text OR private.is_admin()));

CREATE POLICY "kyc_docs_own_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'kyc-documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "kyc_docs_own_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'kyc-documents' AND (storage.foldername(name))[1] = (select auth.uid())::text)
  WITH CHECK (bucket_id = 'kyc-documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "invoices_own_or_admin_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'invoices' AND ((storage.foldername(name))[1] = (select auth.uid())::text OR private.is_admin()));
