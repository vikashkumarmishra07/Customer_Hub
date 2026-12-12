import app from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { initRedis } from './config/redis';

async function bootstrap() {
  try {
    await prisma.$connect();
    console.log('Connected to PostgreSQL via Prisma');

    initRedis();

    const server = app.listen(env.PORT, () => {
      console.log(`ConsumerHub API listening on http://localhost:${env.PORT}`);
    });

    const shutdown = async () => {
      console.log('Shutting down ConsumerHub API...');
      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start ConsumerHub API:', err);
    process.exit(1);
  }
}

bootstrap();
