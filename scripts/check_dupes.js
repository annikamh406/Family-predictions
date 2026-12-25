
const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

// Load env from web/.env.local
dotenv.config({ path: path.resolve(__dirname, '../.env.local') });

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

async function checkDuplicates() {
    console.log("--- Checking Duplicate Users ---");
    const { data: users } = await supabase.from('users').select('*');
    const userMap = {};
    users.forEach(u => {
        const key = JSON.stringify([u.family_id, u.username.trim().toLowerCase()]);
        if (!userMap[key]) userMap[key] = [];
        userMap[key].push(u.id);
    });

    Object.entries(userMap).forEach(([name, ids]) => {
        if (ids.length > 1) {
            console.log(`Duplicate User '${name}':`, ids);
        }
    });

    // Multiple predictions per player and category are intentional.
}

checkDuplicates();
