import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function setupCentres() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI not set');
  }

  console.log('[Setup] Connecting to MongoDB...');
  await mongoose.connect(uri);

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection db handle unavailable');
  }
  const org = await db.collection('organizations').findOne({});
  if (!org) {
    throw new Error('Organization not found in database');
  }

  console.log(`[Setup] Organization: ${org.name} (${org._id})`);

  // Target 4 Indian delivery centres
  const targetCentres = [
    {
      key: 'blr',
      name: 'Bangalore Technology Centre',
      code: 'BLR',
      location: 'Bangalore, Karnataka, India',
      city: 'Bangalore',
      country: 'India',
      timezone: 'Asia/Kolkata',
      address: 'Global Technology Park, Outer Ring Road, Bellandur, Bangalore 560103',
      isActive: true,
      organizationId: org._id,
      updatedAt: new Date(),
    },
    {
      key: 'lko',
      name: 'Lucknow Digital Innovation Centre',
      code: 'LKO',
      location: 'Lucknow, Uttar Pradesh, India',
      city: 'Lucknow',
      country: 'India',
      timezone: 'Asia/Kolkata',
      address: 'Vibhuti Khand, Gomti Nagar, Lucknow 226010',
      isActive: true,
      organizationId: org._id,
      updatedAt: new Date(),
    },
    {
      key: 'pun',
      name: 'Pune Engineering & Cloud Centre',
      code: 'PUN',
      location: 'Pune, Maharashtra, India',
      city: 'Pune',
      country: 'India',
      timezone: 'Asia/Kolkata',
      address: 'Magarpatta Cybercity, Hadapsar, Pune 411028',
      isActive: true,
      organizationId: org._id,
      updatedAt: new Date(),
    },
    {
      key: 'noi',
      name: 'Noida Enterprise Solutions Centre',
      code: 'NOI',
      location: 'Noida, Uttar Pradesh, India',
      city: 'Noida',
      country: 'India',
      timezone: 'Asia/Kolkata',
      address: 'Sector 62, Electronic City, Noida 201309',
      isActive: true,
      organizationId: org._id,
      updatedAt: new Date(),
    },
  ];

  // Fetch existing centres
  const existingCentres = await db.collection('centres').find({}).toArray();
  console.log(`[Setup] Found ${existingCentres.length} existing centres.`);

  const centreMap: Record<string, any> = {};

  for (const tc of targetCentres) {
    // Check if centre with same code or name exists
    let match = existingCentres.find(
      (ec) =>
        ec.name.toLowerCase().includes(tc.city.toLowerCase()) ||
        (ec.code && ec.code.toLowerCase() === tc.code.toLowerCase()) ||
        ec.name === tc.name
    );

    if (match) {
      console.log(`[Setup] Updating existing centre ${match.name} -> ${tc.name}`);
      await db.collection('centres').updateOne(
        { _id: match._id },
        {
          $set: {
            name: tc.name,
            code: tc.code,
            location: tc.location,
            city: tc.city,
            country: tc.country,
            timezone: tc.timezone,
            address: tc.address,
            isActive: true,
            updatedAt: new Date(),
          },
        }
      );
      centreMap[tc.key] = { ...match, ...tc };
    } else {
      console.log(`[Setup] Creating new centre: ${tc.name} (${tc.city})`);
      const res = await db.collection('centres').insertOne({
        ...tc,
        createdAt: new Date(),
      });
      centreMap[tc.key] = { _id: res.insertedId, ...tc };
    }
  }

  // Deactivate any legacy non-matching centres if more than 4
  const activeTargetIds = Object.values(centreMap).map((c: any) => c._id.toString());
  await db.collection('centres').updateMany(
    { _id: { $nin: Object.values(centreMap).map((c: any) => c._id) } },
    { $set: { isActive: false } }
  );

  console.log('[Setup] 4 Active Centres established:');
  for (const [k, c] of Object.entries(centreMap)) {
    console.log(` - [${c.code}] ${c.name} (${c.location}) ID: ${c._id}`);
  }

  // Assign departments to appropriate centres
  const depts = await db.collection('departments').find({}).toArray();
  for (const d of depts) {
    let assignedCentreId = centreMap['blr']._id;
    const name = d.name.toLowerCase();
    if (name.includes('eng')) assignedCentreId = centreMap['blr']._id;
    else if (name.includes('cloud') || name.includes('devops')) assignedCentreId = centreMap['pun']._id;
    else if (name.includes('qa') || name.includes('quality')) assignedCentreId = centreMap['noi']._id;
    else if (name.includes('product') || name.includes('design')) assignedCentreId = centreMap['lko']._id;

    await db.collection('departments').updateOne(
      { _id: d._id },
      { $set: { centreId: assignedCentreId } }
    );
  }

  // Now distribute employees across the 4 centres
  const allUsers = await db.collection('users').find({ isActive: true }).toArray();
  console.log(`[Setup] Distributing ${allUsers.length} users across 4 centres...`);

  const blrId = centreMap['blr']._id;
  const lkoId = centreMap['lko']._id;
  const punId = centreMap['pun']._id;
  const noiId = centreMap['noi']._id;

  for (let i = 0; i < allUsers.length; i++) {
    const u = allUsers[i];
    let assignedCentreId = blrId;

    // Special pin for key demo accounts:
    if (u.email === 'pranithasaripudi@gmail.com') {
      assignedCentreId = blrId; // Admin at Bangalore HQ
    } else if (u.email === 'pranithasaripudii@gmail.com') {
      assignedCentreId = blrId; // Fullstack Developer at Bangalore
    } else if (u.email === 'oliver.lewis@worksphere.io') {
      assignedCentreId = punId; // Cloud Architect at Pune
    } else if (u.email === 'emma.johnson@worksphere.io') {
      assignedCentreId = noiId; // QA Engineer at Noida
    } else if (u.email === 'lily.white@worksphere.io') {
      assignedCentreId = lkoId; // Frontend / Product at Lucknow
    } else if (u.email === 'harper.robinson@worksphere.io') {
      assignedCentreId = lkoId; // Data Engineer at Lucknow
    } else if (u.email === 'employee@worksphere.io') {
      assignedCentreId = blrId; // Alex Rivera at Bangalore
    } else {
      // Distribute rest cyclically based on department or index
      const rem = i % 4;
      if (rem === 0) assignedCentreId = blrId;
      else if (rem === 1) assignedCentreId = lkoId;
      else if (rem === 2) assignedCentreId = punId;
      else assignedCentreId = noiId;
    }

    await db.collection('users').updateOne(
      { _id: u._id },
      { $set: { centreId: assignedCentreId } }
    );
  }

  // Count employees per centre
  const counts = await Promise.all([
    db.collection('users').countDocuments({ centreId: blrId, isActive: true }),
    db.collection('users').countDocuments({ centreId: lkoId, isActive: true }),
    db.collection('users').countDocuments({ centreId: punId, isActive: true }),
    db.collection('users').countDocuments({ centreId: noiId, isActive: true }),
  ]);

  console.log(`[Setup] Employee distribution complete:`);
  console.log(` - Bangalore Technology Centre: ${counts[0]} employees`);
  console.log(` - Lucknow Digital Innovation Centre: ${counts[1]} employees`);
  console.log(` - Pune Engineering & Cloud Centre: ${counts[2]} employees`);
  console.log(` - Noida Enterprise Solutions Centre: ${counts[3]} employees`);

  await mongoose.disconnect();
  console.log('[Setup] Done!');
}

setupCentres().catch((err) => {
  console.error('[Setup] Error:', err);
  process.exit(1);
});

