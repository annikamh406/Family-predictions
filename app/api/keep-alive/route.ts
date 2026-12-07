import { supabase } from '@/utils/supabase'

// Supabase pauses free projects that see too little database activity in a week.
// The timers in vercel.json call this route a few times a day to prevent that.
// It only reads, and never returns any data, so it needs no secret.

// Never cache: every call has to reach the database.
export const dynamic = 'force-dynamic'

const READS_PER_CALL = 3

export async function GET() {
    for (let i = 0; i < READS_PER_CALL; i += 1) {
        const { data, error } = await supabase.from('families').select('id').limit(1)

        if (error || !data?.length) {
            console.error('Keep-alive read failed:', error?.message ?? 'no families returned')
            return Response.json({ ok: false }, { status: 500 })
        }
    }

    return Response.json({ ok: true })
}
