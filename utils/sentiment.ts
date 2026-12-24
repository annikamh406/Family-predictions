export type Sentiment = 'positive' | 'negative' | 'neutral'

// Reviewed from the family's perspective if the statement comes true.
// Match the normalized wording so edits don't silently inherit an old judgment.
// These lookup keys keep prediction text out of the source tree.
const reviewedFamily = 'fd38c7a5-41d8-4154-8546-d8401b72683c'
const reviewed: Record<number, Record<Sentiment, string[]>> = {
    2025: {
        positive: [
            '88b8bc4d', '555e7c18', '0028501e', '407dc3fd', '586232bb', '2f95d390',
            '572ba5d1', '7f08db0c', '06a4d573', '7a94c85d', '19bbba78', '98894e82',
            '23cd83e8',
        ],
        negative: [
            '83479be7', '52d193f2', '0bcd916c', 'a09bf745', 'a46a532c', 'e420a597',
            '6cd88dc5', '31ac04e7', 'e5171354', 'c80d884b',
        ],
        neutral: [
            '76d7b70e', 'f9e6e6a4', '09d062d7', '8457beee', 'd140f978', '740746ab',
            '3eea191a', 'acfa6e91', 'f7e36e40',
        ],
    },
    2026: {
        positive: [
            '54efb7b4', '9e5838a0', '40c9be2d', 'f8852b5d', '3ce6dd4d', 'a7c5d1fd',
            '3b5843d6', '1de3e95f', '99129554', '00dfe250', '555e7c18', 'b7e02529',
            'b15a7874', '08f444eb', '44ff9788',
        ],
        negative: [
            '1992f142', '95e3567d', 'ee2777cf', '256a95ee', 'd32d4661', '7c369b6d',
            '0e513a92', 'd24765e3',
        ],
        neutral: [
            '23279724', '9291e744', 'b42154dc', 'e172f660', '9c88d336', '81f33848',
            'a7fb11db', 'df4c6089', '62e676c1',
        ],
    },
}

function wordingKey(description: string) {
    let hash = 2166136261
    for (const character of description.trim().replace(/\s+/g, ' ')) {
        hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619)
    }
    return (hash >>> 0).toString(16).padStart(8, '0')
}

export function sentimentFor(familyId: string, year: number, description: string): Sentiment | undefined {
    if (familyId !== reviewedFamily || !reviewed[year]) return undefined
    const key = wordingKey(description)
    return (['positive', 'negative', 'neutral'] as const).find(label => reviewed[year][label].includes(key))
}

export const labels = ['positive', 'negative', 'neutral', 'unlabeled'] as const
export type Label = typeof labels[number]
export type LabelChanges = Record<string, Label>
export type LabelSetting = { key: string; value: string }
type Question = { id: string; description: string }

export function labelPrefix(familyId: string, year: number) {
    return `sentiment:${familyId}:${year}:`
}

export function labelKey(familyId: string, year: number, question: Question) {
    return labelPrefix(familyId, year) + question.id + ':' + wordingKey(question.description)
}

export function withLabels<T extends Question>(familyId: string, year: number, questions: T[], settings: LabelSetting[]) {
    const overrides = new Map(settings.map(row => [row.key, row.value]))
    return questions.map(question => {
        const value = overrides.get(labelKey(familyId, year, question))
        const label = labels.find(label => label === value) ?? sentimentFor(familyId, year, question.description)
        return { ...question, sentiment: label === 'unlabeled' ? undefined : label }
    })
}

export function previewLabels<T extends Question>(questions: T[], changes: LabelChanges) {
    return questions.map(question => {
        const label = changes[question.id]
        return label ? { ...question, sentiment: label === 'unlabeled' ? undefined : label } : question
    })
}
