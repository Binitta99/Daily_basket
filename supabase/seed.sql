insert into categories (name, sort_order) values
  ('Dairy', 1), ('Bakery', 2), ('Fruits & Vegetables', 3), ('Staples', 4);

insert into products (category_id, name, price, unit, stock)
select c.id, p.name, p.price, p.unit, p.stock
from (values
  ('Dairy', 'Full Cream Milk', 34, '500 ml', 50),
  ('Dairy', 'Toned Milk', 29, '500 ml', 60),
  ('Dairy', 'Curd', 45, '400 g', 30),
  ('Dairy', 'Eggs', 75, '12 pcs', 40),
  ('Bakery', 'Sandwich Bread', 40, '400 g', 25),
  ('Bakery', 'Whole Wheat Bread', 50, '400 g', 20),
  ('Bakery', 'Butter Buns', 30, '4 pcs', 15),
  ('Fruits & Vegetables', 'Banana', 60, '1 kg', 35),
  ('Fruits & Vegetables', 'Tomato', 40, '1 kg', 45),
  ('Fruits & Vegetables', 'Onion', 35, '1 kg', 80),
  ('Staples', 'Rice', 70, '1 kg', 100),
  ('Staples', 'Sunflower Oil', 150, '1 L', 3)
) as p(cat, name, price, unit, stock)
join categories c on c.name = p.cat;