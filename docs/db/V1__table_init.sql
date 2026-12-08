-- Active: 1793448977537@@127.0.0.1@5432@tahiry@public
-- Consolidated schema baseline.
-- Folds v1_1__db_init, V2_1__account_table, V3_1__weekly_reminder_table,
-- V4_1_email_change and V5_1_forgot_password into a single V1.

create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    username varchar(255) not null,
    email varchar(255) not null unique,
    password_hash varchar(60) not null,
    currency varchar(20) not null,
    pending_email varchar(255),
    email_change_token_hash varchar(255),
    email_change_expires_at timestamptz,
    created_at timestamptz default now()
);

create table if not exists categories (
    id uuid primary key default gen_random_uuid(),
    id_user uuid not null references users(id) on delete cascade,
    cat_type varchar(7) not null check(cat_type in ('EXPENSE', 'INCOME')) default 'EXPENSE',
    cat_name varchar(255) not null
);

create table if not exists account (
    id uuid primary key default gen_random_uuid(),
    id_user uuid not null references users(id) on delete cascade,
    name varchar(50) not null,
    created_at timestamptz default now()
);

create type movement_type as enum ('EXPENSE', 'INCOME', 'TRANSFERT');

create table if not exists money_movements (
    id uuid primary key default gen_random_uuid(),
    id_user uuid not null references users(id) on delete cascade,
    id_category uuid references categories(id) on delete set null,
    id_account uuid references account(id) on delete set null,
    id_account_source uuid references account(id) on delete set null,
    movement_type movement_type not null default 'EXPENSE',
    title varchar(255) not null,
    description text,
    amount numeric(10 , 2) not null,
    logged_for date default current_date,
    logged_at timestamptz default now()
);

create table if not exists weekly_reminder (
    id uuid primary key default gen_random_uuid(),
    id_user uuid not null references users(id) on delete cascade,
    day_of_week smallint not null check (day_of_week between 0 and 6),
    time time not null,
    constraint weekly_reminder_one_per_user unique (id_user)
);

create table if not exists password_reset_token (
    id uuid primary key default gen_random_uuid(),
    id_user uuid not null references users(id) on delete cascade,
    token_hash varchar(255) not null,
    expires_at timestamptz not null,
    used_at timestamptz,
    created_at timestamptz default now()
);
