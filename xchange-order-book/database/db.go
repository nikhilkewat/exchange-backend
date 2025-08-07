package database

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"

	"xchange-order-book/config"
	"xchange-order-book/models"

	"github.com/golang-migrate/migrate"
	"github.com/golang-migrate/migrate/database/postgres"
	_ "github.com/golang-migrate/migrate/source/file"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

var DB *gorm.DB

func InitDB() {

	gormDB, err := config.GetGormDB()
	if err != nil {
		log.Fatal("Failed to initialize database:", err)
	}
	DB = gormDB

	if err := DB.AutoMigrate(&models.Order{}, &models.Trade{}); err != nil {
		log.Fatal("Failed to auto-migrate schema:", err)
	}

	if err := DB.Exec(`
		CREATE INDEX IF NOT EXISTS idx_orders_market_bid_price
		ON orders (market, bid, price, timestamp);
	`).Error; err != nil {
		log.Fatal("Failed to create index:", err)
	}

	log.Println("Database initialized with schema and indexes")
}

func GetDB() *gorm.DB {
	if DB == nil {
		log.Fatal("Database not initialized. Call InitDB() first.")
	}
	return DB
}

func runMigrations(dbConn *sql.DB, logger *zap.Logger) error {
	// Get absolute path to migrations directory
	migrationsPath, err := filepath.Abs("./migrations")
	if err != nil {
		return fmt.Errorf("failed to get migrations path: %w", err)
	}

	// Initialize migration driver
	driver, err := postgres.WithInstance(dbConn, &postgres.Config{})
	if err != nil {
		return fmt.Errorf("failed to create migration driver: %w", err)
	}
	fmt.Println("migrationsPath", migrationsPath)
	// Initialize migrate instance
	m, err := migrate.NewWithDatabaseInstance(
		"file://"+migrationsPath,
		"postgres",
		driver,
	)
	if err != nil {
		return fmt.Errorf("failed to initialize migrate: %w", err)
	}
	defer m.Close()

	// Get current migration status
	currentVersion, dirty, err := m.Version()
	if err != nil && err != migrate.ErrNilVersion {
		return fmt.Errorf("failed to get migration version: %w", err)
	}
	logger.Info("Current migration status",
		zap.Uint("version", currentVersion),
		zap.Bool("dirty", dirty))

	migrationFiles, err := listMigrationFiles(migrationsPath)
	if err != nil {
		return fmt.Errorf("failed to list migration files: %w", err)
	}

	logMigrationStatus(logger, migrationFiles, currentVersion)

	if err := m.Up(); err != nil && err != migrate.ErrNoChange {
		return fmt.Errorf("failed to apply migrations: %w", err)
	}

	newVersion, dirty, err := m.Version()
	if err != nil && err != migrate.ErrNilVersion {
		return fmt.Errorf("failed to get new migration version: %w", err)
	}
	logger.Info("Migrations applied successfully",
		zap.Uint("new_version", newVersion),
		zap.Bool("dirty", dirty))

	logMigrationStatus(logger, migrationFiles, newVersion)

	return nil
}

func listMigrationFiles(migrationsPath string) (map[uint]string, error) {
	files, err := os.ReadDir(migrationsPath)
	if err != nil {
		return nil, err
	}

	migrations := make(map[uint]string)
	for _, file := range files {
		if file.IsDir() {
			continue
		}
		name := file.Name()
		if !isMigrationFile(name) {
			continue
		}
		version, err := extractVersion(name)
		if err != nil {
			continue
		}
		migrations[version] = name
	}
	return migrations, nil
}

func isMigrationFile(name string) bool {
	return filepath.Ext(name) == ".sql" && (len(name) > 7 && (name[len(name)-7:] == ".up.sql" || name[len(name)-9:] == ".down.sql"))
}

func extractVersion(name string) (uint, error) {
	parts := filepath.SplitList(name)
	if len(parts) == 0 {
		return 0, fmt.Errorf("invalid migration file name: %s", name)
	}

	underscoreIndex := -1
	for i, r := range name {
		if r == '_' {
			underscoreIndex = i
			break
		}
	}
	if underscoreIndex <= 0 {
		return 0, fmt.Errorf("no version found in file name: %s", name)
	}
	versionStr := name[:underscoreIndex]
	var version uint
	_, err := fmt.Sscanf(versionStr, "%d", &version)
	if err != nil {
		return 0, fmt.Errorf("invalid version in file name %s: %w", name, err)
	}
	return version, nil
}

func logMigrationStatus(logger *zap.Logger, migrations map[uint]string, currentVersion uint) {
	var applied, pending []string
	for version, name := range migrations {
		if version <= currentVersion {
			applied = append(applied, fmt.Sprintf("Version %d: %s", version, name))
		} else {
			pending = append(pending, fmt.Sprintf("Version %d: %s", version, name))
		}
	}
	sort.Strings(applied)
	sort.Strings(pending)

	logger.Info("Applied migrations", zap.Strings("migrations", applied))
	logger.Info("Pending migrations", zap.Strings("migrations", pending))
}
