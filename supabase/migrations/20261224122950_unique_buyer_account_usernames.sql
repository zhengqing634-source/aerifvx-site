create unique index if not exists store_buyer_accounts_username_lower_key
on private.store_buyer_accounts (lower(username))
where username is not null;