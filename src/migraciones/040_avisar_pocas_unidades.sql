-- Cada producto elige si la tienda avisa "¡Últimas unidades!" cuando le quedan pocas. Hasta ahora se avisaba siempre: los que ya existen siguen igual.
ALTER TABLE productos ADD COLUMN avisar_pocas INTEGER NOT NULL DEFAULT 1;
