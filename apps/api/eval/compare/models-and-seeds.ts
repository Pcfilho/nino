/**
 * Constantes do harness comparativo do #217 (judge cross-vendor + 2 seeds).
 *
 * `COMPARE_MODELS` deliberadamente NÃO inclui o baseline `gemini-2.5-flash-lite` que a issue lista
 * como "descartável": `chat-provider.registry.ts` só reconhece os dois modelos abaixo, e o próprio
 * registry documenta por que um id de modelo nunca entra por suposição — `gemini-3.1-pro` morou
 * ali sem existir no catálogo real até ser verificado contra `GET /v1beta/models` (comentário do
 * registry, 2026-07-25). Adicionar `gemini-2.5-flash-lite` sem essa mesma verificação repetiria o
 * defeito para um modelo que a própria issue trata como opcional. Ver relato da tarefa #217.
 */
export const COMPARE_MODELS = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite'] as const;
export type CompareModel = (typeof COMPARE_MODELS)[number];

/**
 * Duas rodadas com seeds diferentes (critério de aceite da #217): se o ranking entre os modelos
 * flipar de uma seed para a outra, o resultado é ruído, não veredito. `seed` aqui é o campo REAL
 * do `GenerateContentConfig` do Gemini (`@google/genai`), não um contador decorativo — o SDK o usa
 * para tornar a amostragem best-effort determinística por rodada.
 */
export const COMPARE_SEEDS = [1, 2] as const;
export type CompareSeed = (typeof COMPARE_SEEDS)[number];
