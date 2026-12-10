-- PHASE B — apply only after the overdue cleanups PR is on main
-- The meal planner (removed from the app in PR #438). Nine tables; their only
-- rows (one plan and one meal for a test client) are test data (Dane, Dec 10).
-- No code, view or function reads them. Children before parents, no CASCADE.

-- client_meal_actuals
drop trigger if exists client_meal_actuals_touch on public.client_meal_actuals;
drop policy if exists "Managers delete meal actuals" on public.client_meal_actuals;
drop policy if exists "Org members view meal actuals" on public.client_meal_actuals;
drop table if exists public.client_meal_actuals;

-- client_meals
drop trigger if exists client_meals_touch on public.client_meals;
drop policy if exists "Managers delete meals" on public.client_meals;
drop policy if exists "Managers update meals" on public.client_meals;
drop policy if exists "Org members view meals" on public.client_meals;
drop table if exists public.client_meals;

-- client_shopping_items
drop trigger if exists client_shopping_items_touch on public.client_shopping_items;
drop policy if exists "Managers delete shopping items" on public.client_shopping_items;
drop policy if exists "Managers insert shopping items" on public.client_shopping_items;
drop policy if exists "Managers update shopping items" on public.client_shopping_items;
drop policy if exists "Org members view shopping items" on public.client_shopping_items;
drop table if exists public.client_shopping_items;

-- client_recipe_ingredients
drop policy if exists "managers write recipe ingredients" on public.client_recipe_ingredients;
drop policy if exists "org members read recipe ingredients" on public.client_recipe_ingredients;
drop table if exists public.client_recipe_ingredients;

-- client_recipes
drop trigger if exists trg_client_recipes_updated_at on public.client_recipes;
drop policy if exists "managers write recipes" on public.client_recipes;
drop policy if exists "org members read recipes" on public.client_recipes;
drop table if exists public.client_recipes;

-- client_meal_plans
drop trigger if exists client_meal_plans_touch on public.client_meal_plans;
drop policy if exists "Managers delete meal plans" on public.client_meal_plans;
drop policy if exists "Managers insert meal plans" on public.client_meal_plans;
drop policy if exists "Managers update meal plans" on public.client_meal_plans;
drop policy if exists "Org members view meal plans" on public.client_meal_plans;
drop table if exists public.client_meal_plans;

-- client_meal_support
drop trigger if exists trg_client_meal_support_updated on public.client_meal_support;
drop policy if exists "client_meal_support_read" on public.client_meal_support;
drop policy if exists "client_meal_support_write" on public.client_meal_support;
drop table if exists public.client_meal_support;

-- client_nutrition_config
drop trigger if exists client_nutrition_config_touch on public.client_nutrition_config;
drop policy if exists "Managers delete nutrition config" on public.client_nutrition_config;
drop policy if exists "Managers update nutrition config" on public.client_nutrition_config;
drop policy if exists "Org members view nutrition config" on public.client_nutrition_config;
drop table if exists public.client_nutrition_config;

-- org_shopping_library
drop policy if exists "managers write shopping library" on public.org_shopping_library;
drop policy if exists "org members read shopping library" on public.org_shopping_library;
drop table if exists public.org_shopping_library;
