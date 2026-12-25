
const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

// Load env
dotenv.config({ path: path.resolve(__dirname, '../.env.local') });

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

async function fixDuplicates() {
    // Multiple predictions per player and category are intentional.
    console.log("\n--- Fixing Duplicate Users ---");
    const { data: users } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });

    if (users) {
        const seenUsers = new Set();
        const usersToDelete = [];

        for (const u of users) {
            // Normalized username check
            const name = JSON.stringify([u.family_id, u.username.trim().toLowerCase()]);
            if (seenUsers.has(name)) {
                usersToDelete.push(u.id);
            } else {
                seenUsers.add(name);
            }
        }

        if (usersToDelete.length > 0) {
            console.log(`Found ${usersToDelete.length} duplicate users to delete.`);
            // Deleting users can cascade to their bets and predictions.
            const { error: uErr } = await supabase.from('users').delete().in('id', usersToDelete);
            if (uErr) console.error("Error deleting users:", uErr);
            else console.log("✅ Successfully deleted duplicate users.");
        } else {
            console.log("No duplicate users found.");
        }
    }
}

fixDuplicates();
