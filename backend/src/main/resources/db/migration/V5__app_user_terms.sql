-- Kabul edilen kullanım koşulları sürümü ve kabul zamanı. Hesap
-- oluşturulurken dolar; bu migration'dan önceki kullanıcılar NULL kalır,
-- yani "hangi sürümü kabul ettiğini bilmiyoruz".
ALTER TABLE app_user
    ADD COLUMN terms_version VARCHAR(32),
    ADD COLUMN terms_accepted_at TIMESTAMPTZ;

-- Biri olmadan diğeri anlamsız: ikisi de dolu ya da ikisi de boş.
ALTER TABLE app_user ADD CONSTRAINT chk_app_user_terms
    CHECK ((terms_version IS NULL) = (terms_accepted_at IS NULL));
