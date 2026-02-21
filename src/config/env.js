const dotenv = require('dotenv');
const { z } = require('zod');
dotenv.config();
const { Model, DataTypes } = require('sequelize');

module.exports = () => {
    const envSchema = z.object({
        NODE_ENV: z.union([z.undefined(), z.enum(["development", "production"])]),
        DB_HOST: z.union([z.undefined(), z.string()]),
        POSTGRES_PORT: z
            .string()
            .regex(/^[0-9]+$/)
            .transform((value) => parseInt(value)),
            DB_NAME: z.string(),
        DB_USER: z.string(),
        DB_PASSWORD: z.string(),
        PORT: z.union([
            z.undefined(),
            z
                .string()
                .regex(/^[0-9]+$/)
                .transform((value) => parseInt(value)),
        ]),
    });
    const env = envSchema.parse({
        POSTGRES_HOST: process.env.DB_HOST,
        POSTGRES_PORT: process.env.DB_PORT,
        POSTGRES_NAME: process.env.DB_NAME,
        POSTGRES_USER: process.env.DB_USER,
        POSTGRES_PASSWORD: process.env.DB_PASSWORD,
        NODE_ENV: process.env.NODE_ENV,
        APP_PORT: process.env.PORT,
    });
    return env;
};
