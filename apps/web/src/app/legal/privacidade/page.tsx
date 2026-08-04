import type { Metadata } from 'next';

import {
  DATA_OPERATORS,
  LEGAL_CONTACT_EMAIL,
  LEGAL_CONTROLLER_NAME,
  LEGAL_LAST_UPDATED,
  RETENTION_RULES,
} from '@/content/legal';

export const metadata: Metadata = {
  title: 'Política de Privacidade',
  description: 'Política de Privacidade do aplicativo Nino.',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="document-shell">
      <article className="legal-document">
        <header className="document-heading">
          <p className="eyebrow">Informação ao titular</p>
          <h1>Política de Privacidade</h1>
          <p>Última atualização: {LEGAL_LAST_UPDATED}</p>
        </header>

        <section>
          <h2>1. Quem controla seus dados</h2>
          <p>
            O controlador dos dados tratados pelo aplicativo Nino é{' '}
            <strong>{LEGAL_CONTROLLER_NAME}</strong>, pessoa física. Para dúvidas ou para exercer
            seus direitos, escreva para{' '}
            <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
          </p>
        </section>

        <section>
          <h2>2. Dados que tratamos</h2>
          <p>Conforme os recursos usados, o Nino trata:</p>
          <ul>
            <li>e-mail, identificador da conta e dados de autenticação;</li>
            <li>perfil do pet, incluindo nome, espécie e demais informações fornecidas;</li>
            <li>foto original do pet e imagens geradas, como cartoon e set de expressões;</li>
            <li>registros de saúde, medicações, vacinas, peso, dieta e anexos médicos;</li>
            <li>conversas com o Dr. Pet e os registros de saúde usados como contexto;</li>
            <li>informações de compra e estado da assinatura;</li>
            <li>eventos de uso, diagnóstico de falhas e sinais de integridade do app.</li>
          </ul>
        </section>

        <section>
          <h2>3. Para que usamos os dados</h2>
          <p>Usamos esses dados para:</p>
          <ul>
            <li>criar e proteger a conta;</li>
            <li>gerar e exibir o cartoon do pet;</li>
            <li>manter a carteira de saúde e seus lembretes;</li>
            <li>fornecer as respostas do Dr. Pet, com caráter de orientação;</li>
            <li>processar compras, prevenir abuso e manter a segurança do serviço;</li>
            <li>entender o uso, diagnosticar falhas e melhorar o Nino.</li>
          </ul>
          <p>
            O tratamento ocorre para executar o serviço solicitado, cumprir obrigações legais,
            proteger o serviço e atender interesses legítimos compatíveis com os direitos do
            titular. Quando a lei exigir, solicitaremos consentimento específico.
          </p>
        </section>

        <section>
          <h2>4. Operadores que recebem dados</h2>
          <p>
            Não vendemos dados pessoais. Usamos os operadores abaixo apenas para executar as
            finalidades descritas nesta política:
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Operador</th>
                  <th scope="col">O que recebe ou faz</th>
                </tr>
              </thead>
              <tbody>
                {DATA_OPERATORS.map((operator) => (
                  <tr key={operator.name}>
                    <td>{operator.name}</td>
                    <td>{operator.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Alguns operadores processam dados fora do Brasil. Nesses casos, usamos fornecedores
            com medidas contratuais e técnicas adequadas para a transferência internacional.
          </p>
        </section>

        <section>
          <h2>5. Retenção e eliminação</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Dado</th>
                  <th scope="col">Prazo</th>
                </tr>
              </thead>
              <tbody>
                {RETENTION_RULES.map((rule) => (
                  <tr key={rule.data}>
                    <td>{rule.data}</td>
                    <td>{rule.period}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Hoje, o pedido de eliminação é feito pelo e-mail{' '}
            <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a> e atendido
            manualmente. Esta política não afirma que exista exclusão automática. Quando esse
            fluxo estiver disponível no produto, esta seção será atualizada antes do lançamento
            público.
          </p>
          <p>
            Podemos preservar dados estritamente necessários pelo prazo exigido por lei, para
            prevenção a fraude ou para defesa em processos, com acesso restrito.
          </p>
        </section>

        <section>
          <h2>6. Seus direitos</h2>
          <p>
            Você pode pedir confirmação do tratamento, acesso, correção, portabilidade,
            informação sobre compartilhamento, revisão de decisões automatizadas, revogação de
            consentimento e eliminação quando aplicável. Envie o pedido para{' '}
            <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>. Poderemos pedir
            confirmação de identidade para proteger a conta.
          </p>
        </section>

        <section>
          <h2>7. Segurança e crianças</h2>
          <p>
            Aplicamos controles técnicos e organizacionais para proteger os dados. Nenhum sistema
            é infalível; se identificarmos incidente relevante, adotaremos as medidas e
            comunicações previstas em lei. O Nino não é direcionado a crianças e adolescentes
            para criação autônoma de conta.
          </p>
        </section>

        <section>
          <h2>8. Atualizações desta política</h2>
          <p>
            Podemos atualizar esta política para refletir mudanças no produto ou na legislação.
            A data no topo identifica a versão vigente. Mudanças relevantes serão comunicadas por
            meio apropriado.
          </p>
        </section>
      </article>
    </main>
  );
}
