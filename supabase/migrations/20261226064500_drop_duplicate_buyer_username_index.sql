-- The original username_unique index already enforces the same lower(username) uniqueness.
-- This later-created index is identical and has no owning constraint.
DROP INDEX IF EXISTS private.store_buyer_accounts_username_lower_key;
