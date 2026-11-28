const text = (maxLength) => ({ type: 'string', minLength: 1, maxLength });
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const array = (items, minItems, maxItems) => ({ type: 'array', items, minItems, maxItems });

export function outputSchema(label) {
  if (label === 'decision brief') return object({
    summary: text(450), risks: array(text(250), 2, 5), opportunities: array(text(250), 1, 4),
    contingencies: array(text(250), 2, 4), decisionPoints: array(text(250), 2, 4), signals: array(text(250), 3, 5)
  });
  if (label === 'alternative comparison') return object({
    rows: array(object({ dimension: text(80), proceed: text(250), pilot: text(250), wait: text(250) }), 7, 7),
    question: text(140), rationale: text(450)
  });
  if (label.startsWith('actor reaction')) return object({
    reaction: text(600), rationale: text(450), uncertainty: { type: 'string', enum: ['low', 'medium', 'high'] },
    alternativeReaction: text(400), impacts: array(object({ area: text(70), direction: { type: 'string', enum: ['pressure', 'opportunity', 'uncertain'] }, why: text(300) }), 1, 3)
  });
  if (label === 'round synthesis') return object({
    title: text(70), worldUpdate: text(600), worldState: object({ customerConfidence: text(100), competitivePressure: text(100), deliveryReadiness: text(100), regulatoryClarity: text(100) }),
    chain: array(object({ actor: text(70), event: text(250) }), 3, 6), risks: array(text(250), 2, 5), opportunities: array(text(250), 1, 4),
    responseOptions: array(object({ id: { type: 'string', enum: ['pilot', 'commit', 'learn'] }, title: text(70), description: text(220) }), 3, 3)
  });
  return null;
}