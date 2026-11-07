CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `achievements` (
	`user_id` text NOT NULL,
	`achievement` text NOT NULL,
	`earned` integer NOT NULL,
	PRIMARY KEY(`user_id`, `achievement`),
	FOREIGN KEY (`user_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `cars` (
	`user_id` text NOT NULL,
	`car_id` text NOT NULL,
	`color` text NOT NULL,
	`engine` integer DEFAULT 0 NOT NULL,
	`handling` integer DEFAULT 0 NOT NULL,
	`nitro` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`user_id`, `car_id`),
	FOREIGN KEY (`user_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `members` (
	`room_id` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`car` text NOT NULL,
	`color` text NOT NULL,
	`state` text DEFAULT '{}' NOT NULL,
	`updated` integer NOT NULL,
	PRIMARY KEY(`room_id`, `user_id`),
	FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`credits` integer DEFAULT 15000 NOT NULL,
	`xp` integer DEFAULT 0 NOT NULL,
	`selected_car` text DEFAULT 'vortex' NOT NULL,
	`career` integer DEFAULT 0 NOT NULL,
	`races` integer DEFAULT 0 NOT NULL,
	`wins` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `races` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`track` text NOT NULL,
	`mode` text NOT NULL,
	`laps` integer NOT NULL,
	`event` integer,
	`started` integer NOT NULL,
	`finished` integer,
	`time` real,
	`best_lap` real,
	`position` integer,
	`drift` integer,
	`top_speed` real,
	`reward` integer,
	FOREIGN KEY (`user_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`host` text NOT NULL,
	`track` text NOT NULL,
	`laps` integer NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	`starts_at` integer,
	`created` integer NOT NULL
);
