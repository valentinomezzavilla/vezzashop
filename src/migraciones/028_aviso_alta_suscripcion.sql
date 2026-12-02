-- suscripciones.aviso_alta_enviado_en: cuándo se le avisó al equipo (mail a info@vezzadev.com, por n8n) que alguien se suscribió a un plan.
--  Vale una sola vez por suscripción. Las que ya existían se marcan como avisadas: si no, cada una mandaría su aviso en la próxima sincronización.
ALTER TABLE suscripciones ADD COLUMN aviso_alta_enviado_en TEXT;
UPDATE suscripciones SET aviso_alta_enviado_en = actualizada_en WHERE estado <> 'pendiente';
