CREATE TABLE `gamelist_hidden` (
	`game_id` integer PRIMARY KEY NOT NULL,
	FOREIGN KEY (`game_id`) REFERENCES `games`(`id`) ON UPDATE no action ON DELETE cascade
);
