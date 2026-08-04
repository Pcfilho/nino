import { createPinoRequestId, requestIdFrom } from './request-id';

describe('requestId HTTP', () => {
  it('usa o mesmo ID no pino, no header e na cadeia da requisição', () => {
    const response = { setHeader: jest.fn() };

    const requestId = createPinoRequestId({}, response);

    expect(response.setHeader).toHaveBeenCalledWith('x-request-id', requestId);
    expect(requestIdFrom({ id: requestId })).toBe(requestId);
  });
});
