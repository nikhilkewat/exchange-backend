package config

import (
	"database/sql"
	"fmt"
	"log"
	"os"

	"github.com/joho/godotenv"
	_ "github.com/lib/pq"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type config struct {
	db       *sql.DB
	gormDB   *gorm.DB
	dbString string
}

var cfg *config

func GetEnv(key, fallback string) string {
	if value, exists := os.LookupEnv(key); exists {
		return value
	}
	return fallback
}

func LoadConfig() error {
	if err := godotenv.Load("config/.env"); err != nil {
		return err
	}

	dbString := os.Getenv("DB_STRING")
	if dbString == "" {
		return fmt.Errorf("DB_STRING not set in .env")
	}

	cfg = &config{
		dbString: dbString,
	}

	return nil
}

func GetDB() (*sql.DB, error) {
	if cfg == nil {
		return nil, fmt.Errorf("config not loaded")
	}

	if cfg.db == nil {
		db, err := sql.Open("postgres", cfg.dbString)
		if err != nil {
			return nil, fmt.Errorf("failed to open DB: %v", err)
		}

		if err := db.Ping(); err != nil {
			db.Close()
			return nil, fmt.Errorf("failed to ping DB: %v", err)
		}

		cfg.db = db
		log.Println("Connected to Postgres (sql)")
	}

	return cfg.db, nil
}

func GetGormDB() (*gorm.DB, error) {
	if cfg == nil {
		return nil, fmt.Errorf("config not loaded")
	}

	if cfg.gormDB == nil {
		db, err := gorm.Open(postgres.Open(cfg.dbString), &gorm.Config{})
		if err != nil {
			return nil, fmt.Errorf("failed to open GORM DB: %v", err)
		}

		cfg.gormDB = db
		log.Println("Connected to Postgres (GORM)")
	}

	return cfg.gormDB, nil
}

func (c *config) Close() error {
	var errs []error
	if c.db != nil {
		if err := c.db.Close(); err != nil {
			errs = append(errs, fmt.Errorf("failed to close sql DB: %v", err))
		}
	}
	if c.gormDB != nil {
		sqlDB, err := c.gormDB.DB()
		if err != nil {
			errs = append(errs, fmt.Errorf("failed to get GORM sql DB: %v", err))
		} else if err := sqlDB.Close(); err != nil {
			errs = append(errs, fmt.Errorf("failed to close GORM sql DB: %v", err))
		}
	}
	if len(errs) > 0 {
		return fmt.Errorf("errors closing connections: %v", errs)
	}
	return nil
}
