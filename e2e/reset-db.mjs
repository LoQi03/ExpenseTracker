// Az e2e adatbázis ürítése a futás előtt, hogy a tesztek tiszta állapotból induljanak.
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri?.includes('_e2e')) throw new Error(`Csak e2e adatbázis üríthető: ${uri}`);
await mongoose.connect(uri);
await mongoose.connection.dropDatabase();
await mongoose.disconnect();
