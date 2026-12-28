-- Usuaris que ja han rebut l'avís del wrapped mensual de cada període.
-- Cal executar-ho una vegada a la base de dades abans de desplegar l'API.
CREATE TABLE IF NOT EXISTS monthly_wrapped_notifications (
  user_id INT(11) NOT NULL,
  period CHAR(7) NOT NULL COMMENT 'Mes del resum, en format YYYY-MM',
  notified_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, period),
  CONSTRAINT monthly_wrapped_notifications_ibfk_1
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
