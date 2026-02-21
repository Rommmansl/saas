const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const dotenv = require('dotenv');
dotenv.config();

const execAsync = promisify(exec);

async function runMigrations() {
  console.log('Запуск миграций базы данных...');
  const sequelize = new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASSWORD,
    {
      host: process.env.DB_HOST,
      port: process.env.DB_PORT,
      dialect: 'postgres',
      logging: process.env.NODE_ENV === 'development' ? console.log : false,
      pool: {
        max: 10,
        min: 0,
        acquire: 30000,
        idle: 10000
      },
      dialectOptions: {
        ssl: process.env.DB_SSL === 'true' ? {
          require: true,
          rejectUnauthorized: false
        } : false
      }
    }
  );

  try {
    const migrationFile = path.join(__dirname, '../migrations/001_initial_schema.sql');
    
    if (!fs.existsSync(migrationFile)) {
      console.error('Файл миграции не найден:', migrationFile);
      process.exit(1);
    }
    
    const sql = fs.readFileSync(migrationFile, 'utf8');
    
    const commands = sql.split('\n\n').filter(cmd => cmd.trim());
    
    console.log(` Найдено ${commands.length} SQL команд для выполнения`);
    
    for (let i = 0; i < commands.length; i++) {
      const command = commands[i] + ';';
      console.log(`\n Выполнение команды ${i + 1}/${commands.length}...`);
      
      try {
        await sequelize.query(command);
        
      } catch (error) {
        console.error(`Ошибка выполнения команды ${i + 1}:`, error.message);
        throw error;
      }
    }
    
    console.log('\nВсе миграции успешно выполнены!');
    
  } catch (error) {
    console.error('Ошибка выполнения миграций:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  runMigrations();
}

module.exports = runMigrations;