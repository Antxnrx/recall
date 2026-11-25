import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export type RoleBadge = 'Builder' | 'Trader' | 'Creator' | 'Investor' | 'Protocol' | 'Other'

interface ClassifyInput {
  name: string
  username?: string
  bio?: string
  mutual_groups?: string[]
}

interface ClassifyResult {
  role: RoleBadge
  topics: string[]
}

export async function classifyPerson(input: ClassifyInput): Promise<ClassifyResult> {
  const prompt = `Classify this person in a web3/tech hackathon context.

Name: ${input.name}
${input.username ? `Username: @${input.username}` : ''}
${input.bio ? `Bio: ${input.bio}` : ''}
${input.mutual_groups?.length ? `Mutual groups: ${input.mutual_groups.join(', ')}` : ''}

Respond with JSON only, no markdown:
{
  "role": "<one of: Builder, Trader, Creator, Investor, Protocol, Other>",
  "topics": ["<2-4 short topic tags>"]
}

Role definitions:
- Builder: developer, engineer, hacker, founder building a product
- Trader: DeFi, trading, market maker, quant, finance
- Creator: designer, writer, artist, marketer, content
- Investor: VC, angel, fund, scout
- Protocol: core team at a protocol/L1/L2, researcher
- Other: unclear or doesn't fit`

  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 128,
    messages: [{ role: 'user', content: prompt }],
  })

  const text = msg.content[0].type === 'text' ? msg.content[0].text.trim() : '{}'

  try {
    const parsed = JSON.parse(text) as { role: RoleBadge; topics: string[] }
    const validRoles: RoleBadge[] = ['Builder', 'Trader', 'Creator', 'Investor', 'Protocol', 'Other']
    return {
      role: validRoles.includes(parsed.role) ? parsed.role : 'Other',
      topics: Array.isArray(parsed.topics) ? parsed.topics.slice(0, 4) : [],
    }
  } catch {
    return { role: 'Other', topics: [] }
  }
}
