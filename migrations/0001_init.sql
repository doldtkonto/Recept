-- Migration number: 0001 	 Grundschema för kokboken.

CREATE TABLE categories (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE recipes (
  id          INTEGER PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  servings    INTEGER NOT NULL DEFAULT 4 CHECK (servings > 0),
  minutes     INTEGER CHECK (minutes IS NULL OR minutes >= 0),
  image_key   TEXT,                       -- objektnyckel i R2, NULL = ingen bild
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE recipe_categories (
  recipe_id   INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (recipe_id, category_id)
);
CREATE INDEX idx_recipe_categories_category ON recipe_categories(category_id);

CREATE TABLE ingredients (
  id        INTEGER PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  quantity  REAL,                         -- NULL för t.ex. "salt och peppar"
  unit      TEXT,
  name      TEXT NOT NULL
);
CREATE INDEX idx_ingredients_recipe ON ingredients(recipe_id, position);

CREATE TABLE steps (
  id        INTEGER PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  text      TEXT NOT NULL
);
CREATE INDEX idx_steps_recipe ON steps(recipe_id, position);

CREATE TABLE shopping_items (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  name_key   TEXT NOT NULL,               -- normaliserat namn för att slå ihop dubbletter
  quantity   REAL,
  unit       TEXT,
  checked    INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_shopping_items_key ON shopping_items(name_key, unit);
