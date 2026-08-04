export const resources = {
  pt: {
    translation: {
      common: {
        // Usado quando o nome do pet ainda não existe. O nome só é perguntado DEPOIS do reveal
        // (spec-06 §9.5 / #341), então toda copy anterior a ele precisa degradar com elegância.
        // Morava em `onboarding.permission`, cujo step foi removido na #337.
        petFallbackName: 'seu pet',
        // Nome próprio do mascote, mesmo valor em todo idioma (é um nome, não uma tradução).
        // Existe como chave (em vez de string crua no componente) só pra `accessibilityLabel`
        // de NinoMascot.tsx passar pela mesma fonte única de todo texto do app (CLAUDE.md regra 2).
        ninoMascotLabel: 'Nino',
        save: 'Salvar',
        cancel: 'Cancelar',
        close: 'Fechar',
        ok: 'OK',
        continue: 'Continuar',
        back: 'Voltar',
        skip: 'Pular',
        notNow: 'Agora não',
        retry: 'Tentar de novo',
        unknownValue: 'Não informado',
      },
      app: { loading: 'Carregando...' },
      errorBoundary: {
        title: 'Não consegui abrir esta tela',
        body: 'Não consegui continuar. Tenta de novo?',
        retry: 'Tentar de novo',
      },
      tabs: {
        home: 'Hoje',
        health: 'Saúde',
        drPet: 'Dr. Pet',
        profile: 'Perfil',
      },
      auth: {
        // #478 · A ENTRADA. A voz aqui é DIFERENTE da do cadastro de propósito, e a diferença é o
        // ponto: o cadastro CONVENCE alguém que ainda não decidiu; a entrada só reconhece alguém
        // que já é de casa e quer voltar. Vender de novo para quem já comprou é o que faz o tutor
        // que trocou de celular sentir que o app o esqueceu.
        signin: {
          // O gatilho, dentro do sheet de cadastro. Curto porque não pode competir com o CTA de
          // criar conta, que é o que converte o anônimo.
          hasAccount: 'Já tenho conta',
          title: 'Bom te ver de volta',
          // Diz o que ele RECUPERA, não o que ele "acessa": num app de saúde o ativo é o histórico
          // do pet, e é isso que ele veio buscar.
          subtitle: 'Entre pra reencontrar o seu pet e tudo que a gente já registrou dele.',
          emailLabel: 'E-mail',
          emailPlaceholder: 'seu@email.com',
          submit: 'Continuar',
          // Sem culpa e sem adivinhar a causa: pode ser e-mail errado, código errado ou um segundo
          // fator que este app não configurou. A fala serve aos três sem mentir sobre qual foi.
          error: 'Não consegui entrar com esses dados. Confere e tenta de novo.',
          verifyTitle: 'Confirme seu e-mail',
          verifyHint: 'Mandamos um código para {{email}}',
          codeLabel: 'Código',
          codePlaceholder: '000000',
          verifySubmit: 'Entrar',
          // #534: entrada nativa com a Apple, alternativa ao e-mail. Nunca no passo do código,
          // onde o tutor já está no meio do fluxo por e-mail.
          apple: {
            orSeparator: 'ou',
            error: 'Não consegui entrar com a Apple agora. Tenta de novo.',
          },
        },
        signup: {
          // CTA genérico, sem âncora. Ficou SEM call site no funil quando a #341 trocou o pedido
          // de conta pelo bloco ancorado em `anchored` abaixo. Mantido de propósito: é a redação
          // neutra pra qualquer pedido de conta fora do corredor do reveal (onde não existe nome
          // de pet pra ancorar). Se nenhum aparecer, some numa limpeza.
          // #257: sem o emoji que tinha antes. Chave guardada e chave que um dia e adotada, e ela
          // entraria no primeiro call site ja violando a regra do §7 (icone OU emoji, nunca os dois).
          cta: 'Criar minha conta',
          title: 'Salve o cartoon do seu pet',
          subtitle: 'Crie uma conta pra guardar o cartoon e os cuidados do seu pet.',
          emailLabel: 'E-mail',
          emailPlaceholder: 'seu@email.com',
          submit: 'Continuar',
          verifyTitle: 'Confirme seu e-mail',
          verifyHint: 'Mandamos um código para {{email}}',
          codeLabel: 'Código',
          codePlaceholder: '000000',
          verifySubmit: 'Confirmar',
          error: 'Não concluí o cadastro. Tente de novo.',
          // #341: o pedido de conta ancorado no nome do pet (spec-06 §9.5). Duas cercas de copy
          // moram aqui. (1) O sujeito da frase é o pet, nunca a plataforma: "criar conta" é
          // sobre nós, "quer que eu guarde o Bidu" é sobre ele. (2) O que se vende é
          // CONTINUIDADE, nunca a custódia do arquivo (§11.5) - compartilhar e salvar já são
          // livres sem conta (#340), e o corpo diz isso em voz alta pra que nenhuma leitura
          // sugira cartoon refém. Sem nome, `{{name}}` cai em `common.petFallbackName`.
          anchored: {
            title: 'Quer que eu guarde o {{name}} aqui com você?',
            body: 'Com conta eu lembro do {{name}}: carteira de vacina, lembretes de dose e o Dr. Pet ficam sempre à mão. O cartoon já é seu de qualquer jeito, com ou sem conta.',
            cta: 'Guardar o {{name}} comigo',
          },
          // #534: mesma entrada nativa com a Apple do sign-in, espelhada aqui porque o cadastro
          // usa o mesmo desenho de dois passos.
          apple: {
            orSeparator: 'ou',
            error: 'Não consegui concluir com a Apple agora. Tenta de novo.',
          },
        },
      },
      onboarding: {
        nino: {
          // Uma fala só porque agora é UM balão (decisão do Paulo, 2026-07-27): as duas metades
          // eram `title` + `body`, ambas primeira pessoa do Nino, e balão só aceita uma. As
          // palavras são as mesmas; o ponto depois de "Nino" é a emenda de junção. Cerca de copy
          // do canon: ≤90 caracteres (nino-guide.md §2.0), verificada em teste.
          speech: 'Oi, eu sou o Nino. Me mostra uma foto do seu pet e eu desenho ele pra você.',
          cta: 'Quero conhecer meu pet',
          note: 'Grátis e sem cadastro · leva menos de 30s',
        },
        proof: {
          // `title`/`body` prometem cartoons JÁ FEITOS, então só aparecem dentro da vitrine, que
          // só existe quando `PROOF_PAIRS` tem pares reais (#603). Sem pares, quem fala é `style`.
          title: 'Olha como fica',
          body: 'Cartoons que eu já fiz, do jeito que saíram.',
          before: 'A foto',
          after: 'O cartoon',
          cta: 'Quero do meu pet',
          // A prova de traço (#603): o que dá pra afirmar sem nenhum cartoon de cliente na mão. A
          // arte do Nino sai do mesmo style-anchor que o pipeline usa no cartoon do pet, então
          // "no mesmo traço" é fato verificável, não promessa. A `note` é o que impede a tela de
          // deixar o silêncio insinuar uma vitrine que não existe.
          style: {
            // Fala do balão: ≤90 caracteres (nino-guide.md §2.0), verificada em teste.
            speech: 'Esse desenho sou eu. O seu pet sai no mesmo traço.',
            step1: 'Você escolhe uma foto',
            step2: 'Eu desenho o seu pet',
            step3: 'O cartoon é seu, sem conta',
            note: 'Ainda não tenho cartoon de outro pet pra mostrar. O seu pode ser o primeiro.',
          },
        },
      },
      capture: {
        title: 'Captura',
        // #371: saída da captura. "Agora não" e não "Cancelar": desistir da foto não é abortar
        // uma operação, é adiar. O tutor pode voltar quando quiser.
        exit: 'Agora não',
        petSeedError:
          'Não consegui criar o perfil automaticamente. Seu cartoon continua aqui e podemos completar o perfil agora.',
        petSeedCreateProfile: 'Completar perfil do pet',
        appCheckError:
          'Não conseguimos confirmar a segurança deste aparelho. Atualize o app e tente novamente em um celular físico.',
        mascotHint: 'Uma foto de frente, com luz, e eu cuido do resto ✨',
        tip: {
          light: 'luz natural',
          front: 'de frente',
          face: 'rostinho inteiro',
        },
        takePhoto: 'Tirar foto',
        pickPhoto: 'Escolher foto',
        permissionDenied:
          'Não consegui abrir a câmera ou a galeria. Libere o acesso e tente de novo.',
        guidedHint: 'Encaixe o focinho aqui 🐾',
        // #257: sem emoji. Este texto NAO aparece na tela: e o `accessibilityLabel` do obturador,
        // um circulo puramente visual. O leitor de tela anunciava "camera com flash Capturar", ou
        // seja, o emoji virava ruido falado. E a versao sonora do icone duplicado do §7.
        shutter: 'Capturar',
        confirm: {
          guide: 'Essa mesma? Dá pra ver bem o focinho?',
          useThis: 'Usar essa foto',
          retakeCamera: 'Tirar outra',
          retakeLibrary: 'Escolher outra',
        },
        devGenerate: 'Gerar cartoon (dev)',
        devGenerateSet: 'Gerar set de expressões (dev)',
        // #341: a pergunta do nome, feita DEPOIS do reveal (spec-06 §9.1 linha 8). A copy abre
        // celebrando o que já foi entregue, porque a pergunta só existe depois da troca. `skip`
        // é redação de porta aberta, nunca de pendência: pular não vira cobrança em lugar nenhum.
        petName: {
          // A fala NÃO celebra o resultado. O bloco do nome divide a tela com o rating de
          // likeness, e "ficou lindo!" na frente de quem acabou de dizer "não é o meu pet" é a
          // mentira emocional que o ADR 0007 proíbe. Elogiar o cartoon é papel do reveal; aqui o
          // Nino só pergunta, e a pergunta funciona igual nos dois vereditos.
          prompt: 'Me conta uma coisa: como o seu pet se chama?',
          label: 'Nome do pet',
          placeholder: 'O nome do seu pet',
          submit: 'É esse mesmo',
          skip: 'Depois eu digo',
        },
        // #345: a fala do passo 1 tem DUAS formas. No funil de primeira geração o nome do pet
        // ainda não existe (ele é coletado depois do reveal), então a espera usa `step1`; em
        // geração subsequente, com pet já nomeado, usa `step1Named`. Nunca renderizar `{{nome}}`
        // cru. Passos seguintes (`steps`) não citam nome e seguem como estão (spec 13 §4).
        generating: {
          step1: 'Deixa eu olhar bem essa carinha.',
          step1Named: 'Deixa eu olhar bem a carinha de {{nome}}.',
          steps: [
            'Desenhando o focinho...',
            'Escolhendo as cores...',
            'Ajustando o bigode...',
            'Quase lá...',
          ],
        },
      },
      // #293: mensagens acionáveis por classe de erro, nunca o texto cru da API/rede
      // (vaza dev-speak pra UI).
      generation: {
        error: {
          unauthorizedTitle: 'Atualize o app para continuar',
          unauthorized:
            'Seu app precisa de uma atualização pra continuar. Baixa a versão mais recente e tenta de novo.',
          // #344: os DOIS 429 falam diferente porque são muros diferentes. Nenhuma destas falas
          // promete tempo de retorno (spec-06 §10.4) nem pede permissão de notificação (ADR 0002).
          rateLimitedTitle: 'Calma no lápis',
          rateLimited: 'Tô desenhando rápido demais. Espera um pouquinho e toca de novo.',
          quotaAcquisitionTitle: 'Fiquei sem tinta',
          quotaAcquisition:
            'Desenhei tanto que a tinta acabou. Volta mais tarde que eu faço o teu.',
          quotaRegenerationTitle: 'Chega de desenho por ora',
          quotaRegeneration:
            'Já fiz uns quantos pra você. Guarda o que saiu e volta pra gente tentar outros.',
          quotaSessionTitle: 'Descansando o lápis',
          quotaSession: 'Desenhei bastante nesta sessão. Volta depois que eu pego o lápis de novo.',
          tooManyRequestsTitle: 'Preciso de uma pausa',
          tooManyRequests: 'Não consigo desenhar agora. Volta daqui a pouco que eu tento de novo.',
          invalidPhoto:
            'Não consegui usar essa foto. Tenta outra, de preferência com boa luz e o focinho bem visível.',
          network: 'Parece que a conexão oscilou. Tenta de novo em instantes.',
          server: 'Deu um contratempo aqui do meu lado. Tenta de novo em instantes.',
          job: 'Não consegui terminar o cartoon dessa vez. Tenta de novo?',
          jobPhoto: 'Não achei o bichinho nessa foto. Manda outra que eu desenho.',
          // #342: as quatro causas em que a FOTO é o problema (contrato §4). Cada uma pede uma
          // coisa diferente porque cada uma tem conserto diferente. Nenhuma culpa o tutor.
          guard: {
            noPet: 'Não vi nenhum bichinho nessa foto. Manda uma com ele bem no meio do quadro.',
            humanSubject: 'Essa é você! Eu quero o teu pet. Manda uma com só ele no quadro.',
            multiplePets: 'Tem mais de um bichinho aí. Manda uma com um só, que eu capricho nele.',
            notIdentifiable:
              'Achei o bichinho, mas tá difícil de enxergar. Chega mais perto, com mais luz.',
          },
          requestId: 'ID: {{id}} · toque para copiar',
          requestIdCopied: 'ID copiado',
          backToCapture: 'Voltar para captura',
          chooseAnother: 'Escolher outra foto',
        },
      },
      // #116 (LGPD): copy DRAFT, pendente de aprovação do Paulo (produto/legal). Ver PR
      // pra lista exata do que precisa aprovação antes de sair do teste interno.
      consent: {
        title: 'Antes de continuar',
        body: 'Pra criar o cartoon do seu pet, vamos guardar a foto que você enviar e processá-la com serviços de IA de terceiros (Google Gemini e Recraft). Usamos a foto só pra gerar o desenho. Não compartilhamos com mais ninguém.',
        retention:
          'Guardamos a foto enquanto durar esse teste. Se quiser que a gente exclua antes disso, é só pedir pelo suporte.',
        policyLink: 'Ler os termos completos (em breve)',
        checkboxLabel: 'Li e aceito guardar minha foto e usá-la nesses termos',
        continue: 'Aceitar e continuar',
        // #338: recusar é caminho de primeira classe. A copy é neutra de propósito, sem culpa
        // nem aviso do que a pessoa "perde" ao recusar.
        notNow: 'Agora não',
      },
      // Casa anônima (#347, spec-06 §9.6): o que o tutor SEM CONTA lê quando reabre o app.
      // A voz reconhece que ele já esteve aqui e nunca cobra a conta: o convite fala de
      // continuidade (carteira, lembretes, Dr. Pet), jamais da custódia do cartoon, que já é
      // dele e continua compartilhável sem conta (decisão recusada §11.5).
      anonHome: {
        greeting: 'Que bom te ver de novo! Guardei o cartoon aqui pra você.',
        // A mesma boas-vindas SEM a promessa do arquivo, pra quando o cartoon não está mais no
        // disco: dizer "guardei o cartoon" na tela que informa que ele sumiu é o tipo de frase
        // que a ADR 0007 regra 3 barra (afeto só vale honesto).
        greetingWithoutCartoon: 'Que bom te ver de novo!',
        cartoonAlt: 'Cartoon do seu pet',
        share: 'Compartilhar',
        save: 'Salvar',
        another: 'Fazer outro',
        // Título e corpo do `EmptyState`: o corpo não repete o título, senão a mesma frase
        // aparece duas vezes empilhada.
        emptyTitle: 'Não achei o cartoon',
        empty: 'Ele não está mais aqui no aparelho. Quer fazer outro?',
        signup: {
          title: 'Quer que eu cuide dele com você?',
          body: 'Com uma conta eu guardo a carteira de vacina, te lembro das doses e chamo o Dr. Pet quando bater dúvida. O cartoon já é seu de qualquer jeito.',
          accept: 'Criar conta',
          // Recusa neutra, sem culpa e sem lista do que a pessoa "perde": mesma voz do consent.
          decline: 'Agora não',
          link: 'Criar conta',
        },
        // A ORDEM destas duas perguntas é decisão de produto (§9.6 / recusada §11.6): de quem
        // vem ANTES de por quê. Nenhuma copy daqui pode sugerir insatisfação antes de o tutor
        // dizer que o cartoon é do mesmo pet. Por isso a pergunta de abertura é neutra e
        // animada, e a palavra "melhorar" só aparece no ramo do mesmo pet.
        anotherSheet: {
          subject: {
            question: 'Bora! De quem vai ser?',
            samePet: 'Do mesmo pet',
            otherPet: 'De outro pet',
          },
          reason: {
            question: 'O que você quer que eu melhore?',
            hint: 'Pode pular, se preferir.',
            continue: 'Bora tirar a foto',
          },
        },
      },
      rating: {
        // #344 (revisão do PR #419): as rotas de rating também são 429-áveis, então a falha de
        // envio tem fala própria em vez do texto cru com status. Estado pequeno de propósito: o
        // cartoon já está na mão e o rating é pro nosso dataset, não é falha do produto.
        error: {
          tooFast: 'Recebi rápido demais e não consegui registrar. Toca de novo.',
          generic: 'Não consegui registrar tua opinião agora. Toca de novo.',
          // #342 (revisão do PR #424): com a 2ª tentativa guiada na tela os botões de rating já
          // saíram, então "toca de novo" precisa de um botão pra tocar.
          retry: 'Tentar de novo',
        },
        parece: 'Ficou a cara dele?',
        legal: 'Legal',
        ruim: 'Ruim',
        sticker: { legal: 'A cara dele!', ruim: 'Não ficou' },
        enviar: 'Enviar',
        enviado: 'Valeu pelo feedback! 🙌',
        tag: {
          'cor-errada': 'Cor errada',
          'focinho-diferente': 'Focinho diferente',
          'raca-errada': 'Raça errada',
          uncanny: 'Estranho (uncanny)',
          feio: 'Feio',
        },
        expression: {
          heroi: 'Herói',
          feliz: 'Feliz',
          soninho: 'Soninho',
          celebracao: 'Celebração',
          atento: 'Atento',
        },
        set: {
          title: 'Todos parecem o mesmo pet?',
          sim: 'Sim',
          nao: 'Não',
          enviado: 'Valeu pelo feedback do set! 🙌',
        },
      },
      reveal: {
        title: 'Tcharam! ✨',
        subtitle: 'Esse é o {{name}} em cartoon',
        loadError: 'Foi mal! Não consegui carregar o cartoon. Bora tentar de novo?',
        retry: 'Tentar de novo',
        retakePhoto: 'Refazer foto',
        share: 'Compartilhar',
        sharing: 'Preparando...',
        shareDialogTitle: 'Compartilhar o cartoon do seu pet',
        shareUnavailable: 'Compartilhamento não está disponível neste aparelho.',
        shareError: 'Não compartilhei o cartoon. Tente de novo.',
        save: 'Salvar',
        saveSuccess: 'Salvei na sua galeria! 🐾',
        saveError: 'Não consegui salvar o cartoon. Tente de novo.',
        savePermissionDenied:
          'Preciso da sua permissão pra salvar na galeria. Você pode liberar nos Ajustes, ou compartilhar o cartoon agora mesmo.',
        shareInstead: 'Compartilhar agora',
        watermark: 'feito com 🐾 Nino',
        format: {
          stories: 'Stories',
          feed: 'Feed',
        },
        sharePanel: {
          title: 'Escolha o formato',
        },
        savePanel: {
          title: 'Salvar em qual formato?',
        },
        // #386 · gate do Paulo, 2026-07-22, sobre a copy anterior ("Ver o plano do {{name}}"):
        // "isso não parece convidativo, eu que sou o dono do app não tenho certeza do que
        // significa quando leio". O diagnóstico que a issue não tinha: num app COM PAYWALL,
        // "plano" sozinho lê como plano de ASSINATURA, e este CTA leva a `/plan`, cujo botão
        // seguinte ERA `/paywall` (aresta morta na #375), o que CONFIRMAVA a leitura errada em vez
        // de desfazê-la. A ambiguidade não some com a aresta: "plano" continua lendo como
        // assinatura num app que tem uma. Não era
        // copy fraca, era copy ambígua na pior direção possível: o pico emocional pós-reveal
        // parecendo cobrança.
        //
        // A nova nomeia o BENEFÍCIO em vez do artefato, e diz exatamente o que a tela de destino
        // mostra: as quatro coisas que o Nino faz pelo pet (vacina, dose, peso, Dr. Pet). Fica na
        // voz do Nino, como o `plan.intro` da tela de destino já é, e não tem leitura de preço.
        planCta: 'Ver o que eu posso fazer pelo {{name}}',
        // #342 (spec-06 §9.4): likeness reprovado abre a 2ª tentativa guiada. O Nino assume o
        // erro numa fala e dá o caminho na outra. Nenhuma dica é "tenta de novo": cada uma nomeia
        // uma ação que o tutor executa com o celular na mão.
        guidedRetry: {
          ownership: 'Essa não ficou boa mesmo, foi mal! Me deixa tentar outra vez?',
          hint: {
            snout: 'Manda uma bem de pertinho do focinho, que eu acerto os detalhes.',
            light: 'Manda uma com luz do dia, sem sombra em cima dele, que a cor sai certinha.',
            body: 'Manda uma de corpo inteiro, de lado, que eu pego o jeitão dele.',
            face: 'Manda uma de frente, com os olhos bem visíveis e nada tampando o rosto.',
            default: 'Manda uma de frente, com boa luz e o focinho bem visível.',
          },
          accept: 'Tirar outra foto',
          decline: 'Deixa assim',
          // Não promete guardar nada: salvar local é a #339, que ainda não existe neste corredor.
          declined: 'Beleza, esse fica como está. Tô aqui se quiser tentar depois.',
        },
      },
      plan: {
        title: 'O plano de cuidado do {{name}}',
        intro: 'Montei o plano do {{name}} com o que você contou. Seguimos no seu ritmo.',
        // Cabeçalho de seção: texto de sistema, não fala do Nino (a fala dele é o `intro`).
        sectionTitle: 'O que eu faço daqui pra frente',
        cta: 'Continuar',
        item: {
          routine: {
            title: 'Rotina de cuidado',
            body: 'Carteira de vacina, remédio e peso do {{name}} sempre à mão.',
          },
          dose: {
            title: 'Lembrete de dose',
            body: 'Aviso na hora certa da próxima vacina ou remédio do {{name}}.',
          },
          weight: {
            title: 'Acompanhamento de peso',
            body: 'Registre o peso e veja a evolução do {{name}} ao longo do tempo.',
          },
          drPet: {
            title: 'Dr. Pet de plantão',
            body: 'Tire dúvidas sobre o {{name}} com a IA do Dr. Pet, ancorada no histórico dele.',
          },
        },
      },
      paywall: {
        title: 'Desbloqueie tudo pro {{name}}',
        subtitle:
          "HD sem marca d'água, set completo de expressões e limite diário ampliado no Dr. Pet.",
        benefit: {
          hd: "HD sem marca d'água",
          fullSet: 'Set completo (6 imagens) + galeria',
          drPet: 'Limite diário ampliado no Dr. Pet',
          perPet: 'Cartoon próprio pro 2º pet',
          costumes: 'Fantasias sazonais',
        },
        // spec-05 §2: legenda da faixa de Arquétipos. Promete o que EXISTE no produto (ADR 0007
        // §3) e não sugere que cuidado seja pago.
        previewCaption: 'O dia a dia com o seu pet dentro do app.',
        monthly: { label: 'Mensal', price: 'R$ 19,90/mês' },
        annual: { label: 'Anual', price: 'R$ 119,90/ano', hint: '≈ R$ 10/mês · economize ~50%' },
        // spec-05 §3: o CTA nomeia o plano selecionado. O PREÇO fica no cartão logo acima e não
        // dentro do rótulo: "Assinar Anual · R$ 119,90/ano" tem 29 caracteres e estoura o teto de
        // 22 da voz do Nino (`copy-voice-pt-br.md` §3), que é regra de forma e não de gosto.
        subscribePlan: 'Assinar {{plan}}',
        comingSoon: 'Em breve',
        // O botão desabilitado sozinho é mudo: diz que não dá, não diz por quê. Sem fingir loja
        // ativa e sem prometer data (#196).
        comingSoonNote: 'Ainda estou preparando a assinatura.',
        unavailable: 'Indisponível',
        purchaseError: 'A assinatura não deu certo. Tente de novo.',
        restore: 'Restaurar compras',
        restoring: 'Restaurando...',
        restoreError: 'Não restaurei as compras. Tente de novo.',
        termsLink: 'Termos e privacidade',
        dismiss: 'Agora não',
        cancelNote:
          'Renovação automática. Cancele quando quiser nas configurações da loja (App Store/Play Store).',
      },
      drPet: {
        fallbackTitle: 'Dr. Pet',
        // Subtítulo de PERSONA (spec-07 §2). A frase antiga repetia o disclaimer CFMV, que já
        // fica fixo no topo da tela: dois avisos iguais gastam a atenção do único que é
        // regulatório.
        subtitle: 'o {{name}} de jaleco 🩺',
        status: { online: 'Online', offline: 'Sem conexão' },
        empty:
          'Oi! Sou o {{persona}}. Pergunte sobre a saúde do {{name}}. Eu uso o histórico daqui.',
        inputPlaceholder: 'Pergunte ao {{persona}}...',
        offlinePlaceholder: 'Sem conexão. Suas perguntas esperam aqui.',
        send: 'Enviar',
        sending: 'Enviando...',
        failed: 'Não consegui responder agora. Pergunte de novo?',
        loadError: 'Não carreguei a conversa. Tente de novo.',
        stuck: 'Isso está demorando mais que o esperado. Pergunte de novo daqui a pouco.',
        thinking: ['Lendo o histórico...', 'Consultando os registros...', 'Quase lá...'],
        quickQuestions: {
          dog: {
            food: 'Pode comer banana?',
            deworming: 'Hora do vermífugo?',
            weight: 'Peso ideal?',
          },
          cat: {
            food: 'Pode comer atum?',
            hairball: 'Bola de pelo é normal?',
            weight: 'Peso ideal?',
          },
        },
        quota: {
          warningFree: 'Te resta 1 conversa hoje',
          warningPro: 'O {{persona}} está quase no limite de hoje',
          free: {
            body: 'Suas conversas de hoje acabaram. Elas voltam amanhã, ou o plano completo libera o {{persona}} sempre.',
            cta: 'Ver o plano completo',
          },
          pro: {
            body: 'Foram muitas conversas hoje! O {{persona}} volta amanhã cedinho 🩺',
            handoff:
              'Se for algo urgente, procure um veterinário agora. Em emergência, não espere nem o app.',
          },
        },
        error: {
          rateLimit: 'Espere {{seconds}}s e mande de novo.',
          dailyQuota: 'As conversas de hoje chegaram ao limite. Volte amanhã.',
          globalQuota: 'Muita gente está usando o Dr. Pet. Tente de novo daqui a pouco.',
          killSwitch: 'O Dr. Pet está em manutenção. Tente de novo daqui a pouco.',
          generic: 'Não consegui responder. Tente de novo.',
        },
      },
      petProfile: {
        title: 'Perfil do pet',
        // #404 (regra 1): título da ROTA do formulário. Diferente do título da tela de perfil de
        // propósito: o botão de voltar do iOS mostra o título da tela anterior, e dois títulos
        // iguais empilhados não dizem ao tutor onde ele está.
        formTitle: 'Cadastro do pet',
        subtitle: 'O documento do seu companheiro, sempre à mão.',
        // #502: título do `EmptyState` (spec-03, "nunca vazio"). O corpo continua sendo `empty`.
        emptyTitle: 'Aqui mora o documento do pet',
        empty: 'Cadastre o seu pet e eu guardo nome, idade, porte e a carteira toda aqui.',
        create: 'Criar perfil',
        edit: 'Editar perfil',
        // #502: a linha permanente do paywall no Perfil (`docs/design/navegacao.md` §5.3 fechada).
        // Convite honesto (ADR 0007 §3): promete só o que o Pro entrega de verdade e não insinua
        // que cuidado é pago. Saúde é grátis, e o texto não fala em saúde nenhuma.
        pro: {
          title: 'Nino Pro',
          invite: "HD sem marca d'água, set completo de expressões e mais conversas com o Dr. Pet.",
          active: 'Assinatura ativa.',
        },
        error: 'Não carreguei ou salvei o perfil. Tente de novo.',
        name: 'Nome',
        namePlaceholder: 'Nome do pet',
        species: { label: 'Espécie', dog: 'Cão', cat: 'Gato' },
        size: {
          label: 'Porte',
          small: 'Pequeno',
          medium: 'Médio',
          large: 'Grande',
          // #573: as faixas NÃO moram aqui. Elas vêm de `weightBenchmark()` (@nino/shared,
          // versionado como nino-static-species-size-v1) e entram por interpolação. Número copiado
          // para a i18n divergiria em silêncio da curva de peso, que lê a mesma função.
          // (Sem travessão nesta linha de propósito: `check-copy-voice.js` varre o arquivo todo,
          // comentário incluído.)
          referenceCta: 'O que é cada porte?',
          referenceGlyph: '?',
          referenceTitle: 'Porte por peso',
          referenceRange: '{{minKg}} a {{maxKg}} kg',
          referenceDisclaimer:
            'Faixa grosseira para conferir se está tudo bem ({{version}}), não é diagnóstico e não considera raça nem condição corporal. Na dúvida, fale com o veterinário.',
        },
        breed: 'Raça',
        breedPlaceholder: 'Raça ou SRD / não sei',
        unknownBreed: 'SRD / não sei',
        unknownBreedValue: 'SRD / não sei',
        baseColor: 'Cor predominante',
        colorPlaceholder: 'Ex.: caramelo, preto e branco',
        birthdate: 'Data de nascimento',
        birthdatePlaceholder: 'AAAA-MM-DD',
        agePlaceholder: 'Idade aproximada em anos',
        birthdateUnknown: 'Data de nascimento não informada',
        estimated: 'Data aproximada',
        sex: { label: 'Sexo', m: 'Macho', f: 'Fêmea' },
        neutered: 'Castrado',
        answers: { yes: 'Sim', no: 'Não', unknown: 'Não sei' },
        avatarUri: 'Avatar do pet',
        avatarFromCartoon:
          'O avatar é o cartoon que eu desenhei do seu pet. Para trocar, toque em "Fazer um cartoon novo" aqui no perfil.',
        imageLabel: 'Foto de {{name}}',
        // #404: erro de validação de campo, exibido no pêssego de atenção (nunca destructive).
        validation: {
          name: 'Digite o nome do pet.',
          breed: 'A raça não pode passar de 120 caracteres.',
          baseColor: 'A cor não pode passar de 80 caracteres.',
          birthdate: 'Digite uma data válida (AAAA-MM-DD).',
          approximateAge: 'Digite uma idade entre 0 e 50 anos.',
        },
        vaccinations: 'Carteira de vacinação',
        medications: 'Medicações',
        weights: 'Curva de peso',
        diets: 'Alimentação',
        medicalHistory: 'Histórico médico',
        settings: 'Configurações',
        shareCards: 'RG e cards do pet',
        idCardLabel: 'RG PET',
        identitySeal: 'feito com Nino',
        newCartoon: {
          cta: 'Fazer um cartoon novo',
          question: 'Bora desenhar o {{name}} de novo! O que você quer diferente?',
          hint: 'Se quiser, me conta. Pode seguir sem dizer nada também.',
          continue: 'Escolher a foto',
        },
        stats: {
          age: 'idade',
          weight: 'peso',
          size: 'porte',
          ageValue_one: '{{count}} ano',
          ageValue_other: '{{count}} anos',
          weightValue: '{{weight}} kg',
        },
      },
      // Aba "Saúde" (#227): herda os labels de petProfile.vaccinations/medications/etc.
      health: {
        title: 'Saúde',
        // A `subtitle` saiu com a spec-12 §4: com status em cada linha, o hub não precisa mais se
        // explicar (a explicação virou informação).
        //
        // spec-12 §3, a linha de status. Precedência por seção: pendência > em dia > fato neutro >
        // vazio-convite, e a copy é FATO DIRIGIDO AO PET (ADR 0007 regra 2), nunca julgamento do
        // tutor: "A vacina está vencida" ✔ · "Você esqueceu a vacina" ❌. Nenhum vazio usa
        // "Nenhum registro ainda" (spec-03).
        status: {
          vaccinations: {
            upToDate_one: '{{count}} vacina · em dia',
            upToDate_other: '{{count}} vacinas · em dia',
            dueToday: '{{name}} vence hoje',
            dueSoon_one: '{{name}} vence em {{count}} dia',
            dueSoon_other: '{{name}} vence em {{count}} dias',
            overdue: '{{name}} está vencida',
            empty: 'Registre a primeira vacina',
          },
          medications: {
            waiting: 'Dose das {{time}} esperando',
            next_one: '{{count}} ativa · próxima às {{time}}',
            next_other: '{{count}} ativas · próxima às {{time}}',
            allDone: 'Doses de hoje confirmadas',
            active_one: '{{count}} tratamento ativo',
            active_other: '{{count}} tratamentos ativos',
            // Vazio de remédio é BOA notícia, não lacuna (spec-03 §3, ADR 0007).
            empty: 'Nenhum remédio ativo 🌿',
          },
          weights: {
            latestToday: '{{weight}} kg · hoje',
            latest_one: '{{weight}} kg · há {{count}} dia',
            latest_other: '{{weight}} kg · há {{count}} dias',
            empty: 'Registre o primeiro peso',
          },
          diets: {
            active_one: 'Plano ativo · {{count}} refeição por dia',
            active_other: 'Plano ativo · {{count}} refeições por dia',
            empty: 'Monte a rotina do {{name}}',
          },
          medicalHistory: {
            latest: 'Último registro em {{date}}',
            empty: 'Consultas e exames num só lugar',
          },
        },
      },
      dailyDigest: {
        // spec-11 §3: a saudação por período substitui o par estático título/subtítulo em TODOS
        // os estados. O nome do tutor entraria aqui ("Bom dia, {tutor}") quando o AuthProvider
        // passar a expor nome. A spec proíbe placeholder, então até lá é só o período.
        greeting: {
          morning: 'Bom dia',
          afternoon: 'Boa tarde',
          evening: 'Boa noite',
          factLoading: 'Reunindo os cuidados de hoje.',
          factEmpty: 'Ainda não tem nada anotado por aqui.',
          factPending_one: 'Tem {{count}} cuidado esperando hoje.',
          factPending_other: 'Tem {{count}} cuidados esperando hoje.',
          factComplete: {
            firstPerson: 'Estou com tudo em dia 🧡',
            thirdPerson: 'O {{name}} está com tudo em dia 🧡',
          },
          factCompleteAnon: 'Está tudo em dia por aqui 🧡',
        },
        // spec-11 §4, as três variantes do selo. Plural de VERDADE (`_one`/`_other`): o "1
        // cuidados" do #248 nasceu de uma forma plural fixa.
        allDone: {
          title: 'Tudo em dia por hoje',
          count_one: '{{count}} cuidado confirmado hoje',
          count_other: '{{count}} cuidados confirmados hoje',
          freeDayTitle: 'Dia livre, só carinho 🧡',
          nightTitle: 'Tudo em dia, até amanhã 💤',
        },
        // spec-11 §5. Duas famílias de "quando": a dose tem hora, a vacina tem dia.
        nextCare: {
          caption: 'Próximo cuidado',
          fact: '{{name}} · {{when}}',
          timeToday: 'hoje às {{time}}',
          timeTomorrow: 'amanhã às {{time}}',
          timeInDays_one: 'em {{count}} dia, às {{time}}',
          timeInDays_other: 'em {{count}} dias, às {{time}}',
          dayToday: 'hoje',
          dayTomorrow: 'amanhã',
          dayInDays_one: 'em {{count}} dia',
          dayInDays_other: 'em {{count}} dias',
        },
        // spec-11 §6: lote curado, estático, espécie-aware, rotação por dia do ano. Fato +
        // afeto, ZERO dever: curiosidade que termina em cobrança ("você já passeou hoje?")
        // viola a ADR 0007 e não entra. O lote completo (~30 por espécie) é tarefa de conteúdo
        // da issue própria; estes 8 por espécie são a régua de tom.
        // A contagem vive em `useDiscoveryOfTheDay.ts` (DISCOVERY_COUNT) e tem cerca de teste.
        discovery: {
          caption: 'Descoberta do dia',
          dog: {
            0: 'O olfato do {{name}} é até 40x mais sensível que o seu. Um passeio cheio de cheiros é como ler o jornal do dia. 🐾',
            1: 'Quando o {{name}} boceja perto de você, muitas vezes é contágio de calma. Cães pegam o nosso ritmo.',
            2: 'O {{name}} reconhece você pelo cheiro antes de te ver. A memória olfativa dele guarda pessoas por anos.',
            3: 'Aquele rabo abanando pra esquerda ou pra direita muda de significado. O {{name}} conversa com o corpo inteiro.',
            4: 'Cães sonham como a gente. As patinhas que se mexem no sono do {{name}} podem ser uma corrida.',
            5: 'O {{name}} entende cerca de 165 palavras. Falar com ele não é fantasia, é vocabulário.',
            6: 'O focinho úmido do {{name}} ajuda a capturar cheiro. É equipamento de trabalho, não resfriado.',
            7: 'Quando o {{name}} se deita encostado em você, está escolhendo o lugar mais seguro que conhece. 🧡',
          },
          cat: {
            0: 'Sabia que o ronronar do {{name}} também acalma você? A frequência dele reduz o estresse dos dois. 🧡',
            1: 'Gatos dormem até 16 horas por dia. O {{name}} não está sendo preguiçoso, está recarregando o carinho.',
            2: 'Quando o {{name}} pisca devagar pra você, é um jeito de dizer que confia. Pode piscar de volta.',
            3: 'O {{name}} tem bigodes que medem passagens. É por isso que ele sabe onde cabe antes de tentar.',
            4: 'Aquela cabeçada do {{name}} em você marca território de afeto. Você foi oficialmente adotado.',
            5: 'Gatos miam pouco entre si. O {{name}} desenvolveu esse miado quase só pra falar com você.',
            6: 'As almofadinhas das patas do {{name}} suam. É o único lugar do corpo dele que faz isso.',
            7: 'Quando o {{name}} amassa pãozinho no seu colo, está repetindo um gesto de filhote feliz. 🐾',
          },
        },
        error: 'Não consegui atualizar o resumo. Tente de novo daqui a pouco.',
        emptyTitle: {
          firstPerson: 'Vamos montar minha rotina',
          thirdPerson: 'Vamos montar sua rotina',
        },
        emptyBody: {
          firstPerson: 'Cadastre um cuidado meu no perfil. O Nino reúne os próximos aqui.',
          thirdPerson: 'Cadastre um cuidado no perfil. O Nino reúne os próximos aqui.',
        },
        emptyCta: 'Voltar ao perfil',
        completeItem: 'Confirmar cuidado',
        reminderTitle: {
          firstPerson: 'Um lembrete diário sobre mim',
          thirdPerson: 'Um único lembrete diário',
        },
        reminderBody: {
          firstPerson:
            'Às 8h, reúno meus cuidados sem vários pings. Você pode desligar quando quiser.',
          thirdPerson: 'Às 8h, sem vários pings. Você pode desligar quando quiser.',
        },
        notificationTitle: {
          firstPerson: 'Meu resumo de hoje está pronto',
          thirdPerson: 'O resumo de hoje está pronto',
        },
        notificationBody: {
          firstPerson: 'Quando der, veja meus cuidados reunidos em um só lugar.',
          thirdPerson: 'Quando der, veja os cuidados reunidos em um só lugar.',
        },
        item: {
          medication: {
            title: { firstPerson: 'Minha dose prevista', thirdPerson: 'Dose prevista' },
            schedule: '{{dosage}} · {{time}}',
            // ADR 0007 regra 2: saliência sem teto, direção sempre pet-cêntrica. O fato é o
            // relógio da dose ("esperando desde as 18:00"), nunca o tutor ("você esqueceu").
            lateChip: 'Esperando desde as {{time}}',
          },
          immunization: {
            due: 'Vence em {{date}}',
            chip: {
              due_soon: 'Vence em breve',
              overdue: 'Reforço esperando',
            },
          },
          weight: {
            title: { firstPerson: 'Minha pesagem da semana', thirdPerson: 'Pesagem da semana' },
            body: {
              firstPerson: 'Registre meu peso quando puder.',
              thirdPerson: 'Registre o peso quando puder.',
            },
          },
        },
      },
      settings: {
        title: 'Configurações',
        subtitle: 'Ajuste o Nino ao seu jeito.',
        petVoice: {
          title: 'Falar como o pet',
          description:
            'Lembretes e resumos podem chegar em primeira pessoa. Você pode mudar quando quiser.',
          preview: {
            firstPerson: 'Exemplo: “Está na hora do meu cuidado.”',
            thirdPerson: 'Exemplo: “Está na hora do cuidado do seu pet.”',
          },
        },
        account: {
          title: 'Conta',
          signOut: {
            cta: 'Sair da conta',
            confirmTitle: 'Sair da conta?',
            confirmMessage:
              'Você pode entrar de novo quando quiser. O cartoon do seu pet salvo neste aparelho continua aqui.',
            confirmCta: 'Sair',
          },
        },
      },
      petShare: {
        title: 'Cards de {{name}}',
        subtitle: 'Um pedacinho da história de {{name}} pronto para compartilhar.',
        share: 'Escolher formato',
        shareDialogTitle: 'Compartilhar card do pet',
        unavailableTitle: 'Falta o retrato do pet',
        unavailableBody: 'Crie ou adicione um retrato no perfil para montar os cards.',
        identity: {
          title: 'RG do pet',
          description: 'Nome, perfil e retrato no mesmo card.',
          eyebrow: 'RG do pet',
          birthdate: 'Nascimento: {{date}}',
        },
        birthday: {
          title: 'Card de aniversário',
          available: 'Hoje é dia de celebrar! O card comemorativo está pronto.',
          waiting: 'Este card aparece no aniversário informado no perfil.',
          cardTitle: 'Hoje é aniversário de {{name}}!',
          cardBody: 'Mais um ano ao lado de quem cuida dele.',
        },
      },
      ninoEvolution: {
        screenTitle: 'Vínculo com o Nino',
        screenSubtitle: 'Um cantinho para celebrar cada cuidado no seu ritmo.',
        resting: {
          title: 'Nino está por aqui',
          body: 'Quando der, a gente segue cuidando juntinho.',
        },
        happy: {
          title: 'Nino ficou feliz com esse cuidado',
          body: 'Esse cuidado aproximou vocês.',
        },
        celebrating: {
          title: 'Novo marco de vínculo!',
          body: 'Seus cuidados fortaleceram nosso vínculo.',
        },
        // spec-08 §1: preocupado COM O PET, nunca decepcionado com o tutor. Sem lágrima, sem
        // cobrança, sem "de novo": o que o Nino diz aqui é observação, não julgamento.
        concerned: {
          title: 'Estou de olho num cuidado',
          body: 'Tem um item esperando por aí. Quando der, a gente resolve.',
        },
        sleeping: {
          title: 'O Nino está cochilando',
          body: 'A noite é de descanso. A gente continua amanhã.',
        },
        // `paused` é estado de EVOLUÇÃO, não expressão (spec-08 §1): coexiste com a cara ativa e
        // aparece só como texto. Acolhimento na volta é a regra 1 da ADR 0007 escrita em copy.
        paused: {
          title: 'Que bom ver você de volta',
          body: 'O vínculo continua aqui, no seu ritmo.',
        },
        // O fato que explica a cara preocupada. Fica no chip, nunca no rosto do Nino.
        concern: {
          dose: 'Dose das {{time}} esperando',
          vaccine_one: '{{name}} vence em {{count}} dia',
          vaccine_other: '{{name}} vence em {{count}} dias',
          vaccineDue: '{{name}} está esperando',
        },
        error: 'Não consegui carregar o vínculo agora. Tente de novo daqui a pouco.',
        journeyTitle: 'A jornada de vocês',
        careCount_one: '{{count}} cuidado registrado até aqui',
        careCount_other: '{{count}} cuidados registrados até aqui',
        milestoneLabel_one: '{{count}} cuidado',
        milestoneLabel_other: '{{count}} cuidados',
        milestoneReached: 'Conquistado',
        milestoneNext: 'Próximo',
        // ADR 0007: distância, nunca dívida. O acumulador só anda pra frente.
        nextMilestone_one: 'Falta {{count}} cuidado para o próximo marco',
        nextMilestone_other: 'Faltam {{count}} cuidados para o próximo marco',
        allMilestones: 'Vocês passaram por todos os marcos 🧡',
        // #248: plural quebrado ("1 cuidados"), i18next resolve _one/_other pelo count.
        milestone_one: 'Marco de vínculo: {{count}} cuidado',
        milestone_other: 'Marco de vínculo: {{count}} cuidados',
      },
      vaccinations: {
        title: 'Carteira de vacinação',
        // #404 (regra 1): título da ROTA do formulário. Estático, porque o mesmo formulário serve
        // criar e editar: o que muda entre os dois é o conteúdo dos campos, não o assunto da tela.
        formTitle: 'Registro de vacina',
        backTitle: 'Saúde',
        subtitle: 'Vacinas e preventivos do seu pet, com lembretes no aparelho.',
        guide: 'Já deixei o núcleo do {{name}} anotado. Marca o que ele já tomou.',
        defaults: {
          dogPolyvalent: 'Polivalente (núcleo CDV/CAV/CPV-2)',
          catTrivalent: 'Tríplice felina (núcleo FPV/FHV-1/FCV)',
          rabies: 'Antirrábica',
        },
        notRegistered: 'Não registrada',
        // O "· em dia" saiu daqui quando a linha ganhou `StatusChip`: o estado é do chip, esta
        // string é só o FATO da data. Mantê-lo seria dizer "em dia" duas vezes na mesma linha, e
        // pior, mentir na linha de uma vacina atrasada (o chip diria "Atrasada" ao lado).
        registeredAt: 'Registrada em {{date}}',
        addOther: 'Adicionar outra vacina',
        unknownSpeciesTitle: 'Qual é a espécie do seu pet?',
        unknownSpeciesBody: 'Completa o cadastro para eu montar o núcleo certo da carteirinha.',
        completeProfile: 'Completar cadastro',
        coreInfo: {
          title: 'O que significa núcleo?',
          body: 'São vacinas que costumam entrar na proteção essencial da espécie. O veterinário ajusta o plano para a rotina do seu pet.',
          noDatesTitle: 'Sem data inventada',
          noDatesBody: 'A data só aparece depois de um registro confirmado.',
          source: 'Referência: WSAVA VGG 2024',
        },
        emptyTitle: 'Carteirinha novinha',
        emptyBody:
          'Ainda não conheço as vacinas do {{name}} 💉 Registra a primeira que eu guardo tudo aqui.',
        emptyCta: 'Adicionar vacina',
        add: 'Adicionar registro',
        edit: 'Editar',
        delete: 'Excluir',
        error: 'Não carreguei ou salvei a carteira. Tente de novo.',
        offline: 'Você está offline. Exibindo a última carteira salva neste aparelho.',
        name: 'Vacina ou preventivo',
        product: 'Produto / fabricante',
        administeredAt: 'Data de aplicação',
        nextDueAt: 'Próxima dose',
        reminderDays: 'Lembrar quantos dias antes',
        notes: 'Observações',
        datePlaceholder: 'AAAA-MM-DD',
        optionalDatePlaceholder: 'AAAA-MM-DD (opcional)',
        // #404: erro de validação de campo, exibido no pêssego de atenção (nunca destructive).
        validation: {
          name: 'Digite o nome da vacina ou preventivo.',
          product: 'O produto não pode passar de 160 caracteres.',
          administeredAt: 'Escolha uma data válida.',
          nextDueAt: 'Escolha uma data válida.',
          reminderDaysBefore: 'Escolha entre 0 e 90 dias.',
          notes: 'As observações não podem passar de 1000 caracteres.',
        },
        reminderTitle: {
          firstPerson: 'Meu cuidado está chegando',
          thirdPerson: 'Cuidado do pet chegando',
        },
        reminderBody: {
          firstPerson: 'Minha dose de {{name}} está chegando. Quando der, confira por aqui.',
          thirdPerson: '{{name}} está perto da próxima dose.',
        },
        kind: { vaccine: 'Vacina', dewormer: 'Vermífugo', flea_tick: 'Antipulgas' },
        status: { up_to_date: 'Em dia', due_soon: 'Próxima', overdue: 'Atrasada' },
      },
      permissionWarmUp: {
        camera: {
          title: 'Hora de fotografar seu pet!',
          body: 'Preciso da câmera pra criar o cartoon dele. Você pode fazer isso depois.',
        },
        photoLibrary: {
          title: 'Escolher uma foto',
          body: 'Preciso acessar suas fotos pra criar o cartoon do seu pet. Só essa foto, nada mais.',
        },
        notifications: {
          title: 'Quer uma ajuda nos horários?',
          body: 'Posso lembrar das doses neste aparelho. Você decide e pode desligar quando quiser.',
        },
      },
      medications: {
        title: 'Agenda de medicação',
        // #404 (regra 1): título da ROTA do formulário. É "Tratamento" e não "Medicação" porque é a
        // palavra que a própria agenda usa para a lista de onde ele vem (`medications.treatments`).
        formTitle: 'Tratamento',
        subtitle: 'Organize as doses e confirme cada cuidado.',
        today: 'Doses de hoje',
        previousDay: 'Anterior',
        nextDay: 'Próximo',
        treatments: 'Tratamentos',
        viewAgenda: 'Ver agenda',
        noDosesTodayTitle: 'Nada agendado pra hoje',
        noDosesTodayBody: 'Dia livre pro carinho 🧡',
        emptyTitle: 'Nenhum remédio por aqui',
        emptyBody: 'Tomara que continue assim! 🌿 Se um dia precisar, eu lembro você de cada dose.',
        add: 'Adicionar medicação',
        edit: 'Editar',
        delete: 'Excluir',
        error: 'Não consegui atualizar a agenda. Tente de novo daqui a pouco.',
        name: 'Nome da medicação',
        dosage: 'Dose',
        times: 'Horários',
        timeRowLabel: 'Horário {{position}}',
        addTime: 'Adicionar horário',
        removeTime: 'Remover horário',
        startsAt: 'Início',
        endsAt: 'Término',
        datePlaceholder: 'AAAA-MM-DD',
        optionalDate: 'AAAA-MM-DD (opcional)',
        instructions: 'Orientações',
        given: 'Dei ✓',
        missed: 'Não deu hoje',
        validation: {
          name: 'Digite o nome da medicação.',
          dosage: 'Digite a dose.',
          times: 'Adicione de 1 a 8 horários, sem repetir.',
          startsAt: 'Escolha uma data de início válida.',
          endsAt: 'O término não pode ser antes do início.',
          instructions: 'As orientações não podem passar de 500 caracteres.',
        },
        reminderTitle: {
          firstPerson: 'Hora do meu cuidado',
          thirdPerson: 'Hora do cuidado',
        },
        reminderBody: {
          firstPerson: 'Está na hora do meu {{name}} · {{dosage}}. Quando der, confirme por aqui.',
          thirdPerson: '{{name}} · {{dosage}}. Quando der, confirme por aqui.',
        },
        reminderGenericBody: {
          firstPerson: 'Tenho um cuidado agendado. Quando der, confirme por aqui.',
          thirdPerson: 'Tem um cuidado agendado. Quando der, confirme por aqui.',
        },
        treatmentCompleted: 'Tratamento concluído',
        enableReminders: 'Ativar lembretes',
        status: {
          pending: 'Aguardando confirmação',
          given: 'Cuidado confirmado',
          missed: 'Tudo bem. Seguimos na próxima',
        },
      },
      weights: {
        title: 'Curva de peso',
        // #404 (regra 1): título do cabeçalho nativo da rota `/weight-entry`. Estático porque o
        // mesmo formulário serve criar e editar.
        formTitle: 'Registro de peso',
        subtitle: 'Acompanhe as mudanças e leve o histórico às consultas.',
        emptyTitle: 'Quanto pesa o {{name}}?',
        emptyBody: 'Registrando de vez em quando, eu desenho a curva dele pra você acompanhar.',
        add: 'Registrar peso',
        edit: 'Editar registro',
        delete: 'Excluir',
        error: 'Não carreguei ou salvei o peso. Tente de novo.',
        weightKg: 'Peso em kg',
        weightPlaceholder: 'Ex.: 12,5',
        measuredAt: 'Data da medição',
        notes: 'Observações (opcional)',
        // #404: erro de validação de campo, exibido no pêssego de atenção (nunca destructive).
        validation: {
          weightKg: 'Digite um peso válido, até 200 kg.',
          measuredAt: 'Escolha uma data válida.',
          notes: 'As observações não podem passar de 500 caracteres.',
        },
        size: { label: 'Porte de referência', small: 'Pequeno', medium: 'Médio', large: 'Grande' },
        curve: 'Evolução',
        // #248 (varredura): mesmo padrão de plural quebrado do card de vínculo.
        chartLabel_one: 'Curva com {{count}} registro de peso',
        chartLabel_other: 'Curva com {{count}} registros de peso',
        pointLabel: '{{weight}} kg em {{date}}',
        benchmarkTitle: 'Referência simples',
        setProfileSize: 'Definir porte no perfil',
        benchmarkRange: 'Faixa visual para espécie e porte: {{minKg}} a {{maxKg}} kg.',
        insideRange: 'O último registro está dentro desta referência visual.',
        outsideRange:
          'O último registro está fora da referência visual. Converse com o veterinário.',
        benchmarkDisclaimer:
          'Referência geral interna ({{version}}), não substitui avaliação veterinária nem considera raça e condição corporal.',
        trend: {
          insufficient_data: 'Registre pelo menos dois pesos para ver a tendência.',
          stable: 'O peso está estável entre os dois últimos registros.',
          gaining: 'O peso tem subido. Acompanhe com o veterinário.',
          losing: 'O peso tem baixado. Acompanhe com o veterinário.',
        },
        entrySummary: '{{weight}} kg · {{date}}',
      },
      diets: {
        title: 'Plano de alimentação',
        // #404 (regra 1): título da ROTA do formulário. Diferente do título da lista de propósito:
        // o botão de voltar do iOS mostra o título da tela anterior, e dois "Plano de alimentação"
        // empilhados não diriam ao tutor onde ele está.
        formTitle: 'Plano alimentar',
        subtitle:
          'Registre a rotina informada por você ou pelo veterinário, sem cálculo automático.',
        emptyTitle: 'Como o {{name}} come?',
        emptyBody:
          'Me conta a rotina de comida. Eu ajudo a manter o ritmo, sem cálculo automático e do seu jeito.',
        emptyCta: 'Montar plano',
        add: 'Adicionar plano',
        edit: 'Editar',
        delete: 'Excluir',
        error: 'Não carreguei ou salvei o plano. Tente de novo.',
        foodName: 'Alimento',
        foodPlaceholder: 'Ex.: ração habitual',
        portion: 'Porção por refeição',
        portionPlaceholder: 'Ex.: 80',
        units: { g: 'g', ml: 'ml', unit: 'unidade' },
        times: 'Horários das refeições',
        mealTime: 'Horário {{index}}',
        addTime: 'Adicionar horário',
        removeTime: 'Remover horário {{index}}',
        notes: 'Observações (opcional)',
        // #404: erro de validação de campo, exibido no pêssego de atenção (nunca destructive).
        validation: {
          foodName: 'Digite o nome do alimento.',
          portionAmount: 'Digite uma porção válida.',
          times: 'Os horários não podem se repetir.',
          notes: 'As observações não podem passar de 1000 caracteres.',
        },
        reminders: 'Lembretes locais neste aparelho',
        reminderTitle: {
          firstPerson: 'Hora da minha refeição',
          thirdPerson: 'Hora da alimentação',
        },
        reminderBody: {
          firstPerson:
            'Minha porção de {{food}} é {{amount}} {{unit}}. Quando der, prepare pra mim.',
          thirdPerson: '{{food}} · {{amount}} {{unit}}. Esta é a porção que você registrou.',
        },
        perMeal: '{{amount}} {{unit}} por refeição',
        perDay: '{{amount}} {{unit}} por dia, em {{meals}} refeições',
        disclaimer: 'Registro manual. Não substitui orientação veterinária ou do fabricante.',
      },
      petHealthExport: {
        title: 'Compartilhar carteira',
        subtitle: 'Gere um link temporário para compartilhar o resumo de saúde do seu pet.',
        generate: 'Gerar link e QR',
        sharePdf: 'Compartilhar PDF',
        shareTitle: 'Carteira de saúde do pet',
        renew: 'Gerar novo link',
        revoke: 'Revogar este link',
        expires: 'Disponível até {{date}}',
        error: 'Não criei ou revoguei o link. Tente de novo.',
      },
      medicalHistory: {
        title: 'Histórico médico',
        // #404 (regra 1): título do cabeçalho nativo da rota `/medical-record`. Estático porque o
        // mesmo formulário serve criar e editar.
        formTitle: 'Registro médico',
        subtitle: 'Exames, receitas e observações importantes do seu pet em um só lugar.',
        emptyTitle: 'Tudo num lugar só',
        emptyBody: 'Consultas, exames e receitas do {{name}} ficam guardados aqui, sempre à mão.',
        add: 'Adicionar registro',
        edit: 'Editar',
        delete: 'Excluir',
        error: 'Não carreguei ou salvei o histórico. Tente de novo.',
        recordTitle: 'Título',
        occurredAt: 'Data',
        datePlaceholder: 'AAAA-MM-DD',
        notes: 'Observações (opcional)',
        // #404: erro de validação de campo, exibido no pêssego de atenção (nunca destructive).
        validation: {
          title: 'Digite um título para o registro.',
          occurredAt: 'Escolha uma data válida.',
          notes: 'As observações não podem passar de 2000 caracteres.',
        },
        addPhoto: 'Anexar foto',
        changePhoto: 'Trocar foto',
        addFile: 'Anexar foto ou PDF',
        photoError: 'Não carreguei a foto. Confira o acesso e tente de novo.',
        attachmentCount_one: '{{count}} anexo',
        attachmentCount_other: '{{count}} anexos',
        proTitle: 'A história de saúde sempre à mão',
        proBenefit:
          'No Nino Pro, você organiza exames, receitas, fotos e notas para levar às consultas.',
        proCta: 'Conhecer o Nino Pro',
        type: { exam: 'Exame', prescription: 'Receita', other: 'Outro' },
      },
      ninoInterview: {
        fallbackName: 'seu pet',
        skip: 'Pular por agora',
        // Texto de SISTEMA (rótulo de acessibilidade do trilho de passos), não fala do Nino:
        // neutro, sem contração e sem número. A posição e o total chegam ao VoiceOver por
        // `accessibilityValue`. O porquê está em `components/InterviewTrail.tsx`.
        trail: { label: 'Andamento da conversa' },
        // #341: a segunda chance de dar nome, só pra quem pulou no reveal. A fala NÃO cobra o
        // que ele pulou ("você não me disse o nome ainda") nem justifica a repetição: pular foi
        // um direito, e repetir a pergunta como cobrança transformaria o direito em pendência
        // (ADR 0007). O Nino simplesmente pergunta de novo, do mesmo jeito leve.
        name: {
          question: 'Agora me conta: como o seu pet se chama?',
          label: 'Nome do pet',
          placeholder: 'O nome do seu pet',
          submit: 'É esse mesmo',
        },
        identity: {
          confirm: 'Reparei umas coisas no {{name}} enquanto desenhava. Acertei?',
          hint: 'Errei alguma? É só tocar nela que eu tiro.',
          cta: 'Isso mesmo',
          ask: 'Ainda não consegui reparar direito no {{name}}. Ele é cão ou gato?',
          species: { dog: 'É um cão', cat: 'É um gato' },
          coat: { short: 'pelo curto', medium: 'pelo médio', long: 'pelo longo' },
        },
        // LEI DE CONTEÚDO (#348, spec-06 §10.5) para quem escrever as próximas:
        // NUNCA uma afirmação clínica. Só curiosidade cultural, histórica ou de comportamento.
        // Qualquer coisa de saúde ("essa raça tende a ter o problema X", "vive em média N anos",
        // "precisa de tal cuidado") é território do Dr. Pet, com disclaimer CFMV, e destrói a
        // credibilidade veterinária se sair da boca do mascote.
        // Nunca gerada por IA em runtime: custo, latência e risco de afirmação falsa.
        // Lista SEMENTE. A curadoria completa é pendência do Paulo (`manual-paulo` na #348);
        // quem ampliar acrescenta o slug em `breedCuriosity.ts` e o texto aqui, em pt E en.
        curiosities: {
          srdDog: 'Vira-lata caramelo é praticamente o cão não-oficial do Brasil 🇧🇷',
          srdCat:
            'Gato sem raça definida é o mais comum do Brasil, e cada um vem com uma estampa que não se repete.',
          shihTzu: 'Shih tzu quer dizer "cãozinho leão" em chinês.',
          poodle:
            'O corte clássico do poodle nasceu na França, para o cão nadar mais solto quando acompanhava caçadas na água.',
          yorkshire:
            'O yorkshire surgiu nas fábricas do norte da Inglaterra, e só depois virou cão de colo.',
          pinscher:
            'Pinscher quer dizer "mordedor" em alemão, e o nome combina mais com a personalidade que com o tamanho.',
          golden:
            'O golden retriever foi criado na Escócia justamente para trazer de volta o que caía na água.',
          labrador:
            'O labrador veio da Terra Nova, no Canadá, onde ajudava pescadores a puxar as redes.',
          pug: 'O pug era cão de companhia dos imperadores chineses, e alguns tinham guarda própria.',
          siames: 'No Sião, hoje Tailândia, o gato siamês vivia em templos e palácios.',
          persa: 'O gato persa chegou à Europa no século 17, trazido da Pérsia por viajantes.',
          maineCoon: 'O maine coon é o gato oficial do estado do Maine, nos Estados Unidos.',
        },
        age: {
          question: 'Quantos anos o {{name}} tem, mais ou menos?',
          options: {
            // As faixas encostam uma na outra de proposito: com 'de 1 a 3' seguido de 'de 4 a 7'
            // um pet de 3 anos e meio nao cabia em lugar nenhum. A pergunta e 'mais ou menos',
            // entao o limite compartilhado e melhor que o buraco.
            puppy: { label: 'Filhote', hint: 'até 1 ano' },
            young: { label: 'Jovem', hint: 'de 1 a 4 anos' },
            adult: { label: 'Adulto', hint: 'de 4 a 8 anos' },
            senior: { label: 'Idoso', hint: 'mais de 8 anos' },
          },
        },
        weight: {
          question: 'E o peso do {{name}}, mais ou menos quanto?',
          // #peso-digitado: digitar é o caminho preferido (o Paulo pediu, por conta das
          // medicações); a faixa abaixo continua como atalho pra quem não sabe o número de cabeça.
          inputLabel: 'Peso em kg',
          inputPlaceholder: 'Ex.: 8,5',
          inputSubmit: 'Confirmar peso',
          orPickBand: 'Ou, se não souber o número agora:',
          options: {
            dog: {
              xs: 'Até 10 kg',
              sm: 'De 10 a 25 kg',
              md: 'De 25 a 45 kg',
              lg: 'Mais de 45 kg',
            },
            cat: { xs: 'Até 3 kg', sm: 'De 3 a 5 kg', md: 'De 5 a 7 kg', lg: 'Mais de 7 kg' },
            // Escala NEUTRA, pra quando a especie nao foi respondida (o caminho degradado e o
            // unico vivo hoje). Antes todo dono de gato via a escala de cao por padrao.
            unknown: {
              xs: 'Até 5 kg',
              sm: 'De 5 a 15 kg',
              md: 'De 15 a 30 kg',
              lg: 'Mais de 30 kg',
            },
          },
        },
        vaccines: {
          question: 'As vacinas do {{name}} estão em dia?',
          options: {
            upToDate: 'Estão em dia',
            unsure: 'Não sei dizer',
            behind: 'Tem vacina atrasada',
          },
        },
        // O plano descreve O QUE O NINO FAZ DE VERDADE HOJE, e só isso. Calendário de vacina,
        // dose e diagnóstico são do Dr. Pet, com o disclaimer CFMV canônico (`DRPET_DISCLAIMER`,
        // renderizado no rodapé).
        //
        // A revisão adversarial da #346 derrubou o bloco `vaccine.schedule.*` inteiro: ele
        // afirmava um ritmo de lembrete derivado da IDADE ("ficam mais juntinhos", "espaçar ao
        // longo do ano") que NADA no app produz: lembrete de imunização nasce só do `nextDueAt`
        // de uma linha já cadastrada na carteira, e a entrevista não cadastra linha nenhuma. Pela
        // mesma razão o `status.upToDate` deixou de prometer aviso e passou a CONDICIONAR o aviso
        // ao cadastro da carteira, que é verdade. `carePlanCopy.test.ts` é a cerca mecânica disso.
        plan: {
          intro: 'Pronto! Esse é o primeiro plano de cuidado do {{name}} 🧡',
          cta: 'Ir pra casa do {{name}}',
          vaccine: {
            title: 'Carteira de vacinação',
            action: 'Abrir a carteira do {{name}}',
            unknown:
              'A carteira de vacinação do {{name}} fica aqui. Quando você cadastrar o que ele já tomou, eu passo a te lembrar das próximas.',
            status: {
              upToDate:
                'Que bom que estão em dia! Cadastre a carteira do {{name}} aqui e eu passo a te lembrar quando a próxima chegar perto.',
              unsure:
                'Sem problema. A carteira do {{name}} fica aqui pra gente conferir junto quando você quiser.',
              behind:
                'Obrigado por me contar. Dá pra começar pela carteira do {{name}} quando você quiser, no seu tempo.',
            },
          },
          weight: {
            title: 'Peso',
            unknown: 'Quando você quiser me contar o peso, eu registro o porte do {{name}} aqui.',
            band: 'Peso do {{name}}: {{band}}.',
            dose: 'Guardei o porte dele a partir dessa faixa.',
            // #peso-digitado: número digitado é medição de verdade, então a copy some da
            // "faixa" e passa a falar de curva, que é literalmente o que vira a primeira entrada.
            exact: 'Peso do {{name}}: {{weight}} kg.',
            exactDose:
              'Comecei a curva de peso do {{name}} com esse valor, e guardei o porte também.',
          },
          watch: {
            title: 'O que acompanhar',
            unknown: 'A curva de peso é um bom começo. Conforme você me contar mais, eu ajusto.',
            age: {
              puppy: 'Filhote muda rápido, então a curva de peso enche depressa.',
              steady: 'Nessa fase a curva de peso costuma ficar bem estável.',
              senior: 'Nessa idade a curva de peso é o que eu mais acompanho.',
            },
            species: {
              dog: 'Nos cães, o peso costuma variar junto com a rotina de passeios.',
              cat: 'Nos gatos, o peso costuma variar mais devagar, e a curva ajuda a enxergar.',
            },
          },
        },
      },
    },
  },
  en: {
    translation: {
      common: {
        petFallbackName: 'your pet',
        ninoMascotLabel: 'Nino',
        save: 'Save',
        cancel: 'Cancel',
        close: 'Close',
        ok: 'OK',
        continue: 'Continue',
        back: 'Back',
        skip: 'Skip',
        notNow: 'Not now',
        retry: 'Try again',
        unknownValue: 'Not provided',
      },
      app: { loading: 'Loading...' },
      errorBoundary: {
        title: "I couldn't open this screen",
        body: "I couldn't continue. Try again?",
        retry: 'Try again',
      },
      tabs: {
        home: 'Today',
        health: 'Health',
        drPet: 'Dr. Pet',
        profile: 'Profile',
      },
      auth: {
        // #478: see the pt block. Sign-in speaks to someone who is already ours and came back;
        // selling again to a returning tutor is what makes a phone swap feel like being forgotten.
        signin: {
          hasAccount: 'I already have an account',
          title: 'Good to see you back',
          subtitle: "Sign in to find your pet and everything we've recorded about them.",
          emailLabel: 'Email',
          emailPlaceholder: 'you@email.com',
          submit: 'Continue',
          error: "I couldn't sign you in with those details. Check them and try again.",
          verifyTitle: 'Confirm your email',
          verifyHint: 'We sent a code to {{email}}',
          codeLabel: 'Code',
          codePlaceholder: '000000',
          verifySubmit: 'Sign in',
          apple: {
            orSeparator: 'or',
            error: "I couldn't sign in with Apple right now. Try again.",
          },
        },
        signup: {
          // #257: no emoji, same reason as pt.
          cta: 'Create my account',
          title: "Save your pet's cartoon",
          subtitle: "Create an account to save the cartoon and your pet's care.",
          emailLabel: 'Email',
          emailPlaceholder: 'you@email.com',
          submit: 'Continue',
          verifyTitle: 'Confirm your email',
          verifyHint: 'We sent a code to {{email}}',
          codeLabel: 'Code',
          codePlaceholder: '000000',
          verifySubmit: 'Confirm',
          error: "I couldn't finish signup. Try again.",
          // #341: same two copy fences as the pt-BR block. The pet is the subject of the
          // sentence, and what the account sells is continuity, never custody of the file.
          anchored: {
            title: 'Want me to keep {{name}} here with you?',
            body: 'With an account I remember {{name}}: the vaccination wallet, dose reminders and Dr. Pet stay one tap away. The cartoon is yours either way, account or not.',
            cta: 'Keep {{name}} with me',
          },
          apple: {
            orSeparator: 'or',
            error: "I couldn't finish with Apple right now. Try again.",
          },
        },
      },
      onboarding: {
        nino: {
          speech: 'Hi, I am Nino. Show me a photo of your pet and I’ll draw them for you.',
          cta: 'Meet my pet',
          note: 'Free, no account needed · takes less than 30s',
        },
        proof: {
          title: 'See how it turns out',
          body: 'Cartoons I’ve already made, exactly as they came out.',
          before: 'The photo',
          after: 'The cartoon',
          cta: 'I want one of my pet',
          style: {
            speech: 'This drawing is me. Your pet comes out in the same style.',
            step1: 'You pick a photo',
            step2: 'I draw your pet',
            step3: 'The cartoon is yours, no account',
            note: 'I have no other pet’s cartoon to show yet. Yours can be the first.',
          },
        },
      },
      capture: {
        title: 'Capture',
        // #371: same reasoning as pt. Giving up on the photo is postponing, not aborting.
        exit: 'Not now',
        petSeedError:
          "I couldn't create the profile automatically. Your cartoon is still here, and we can complete the profile now.",
        petSeedCreateProfile: "Complete pet's profile",
        appCheckError:
          "We couldn't verify this device. Update the app and try again on a physical phone.",
        mascotHint: "A front-facing photo, with good light, and I'll take care of the rest ✨",
        tip: {
          light: 'natural light',
          front: 'facing forward',
          face: 'whole face',
        },
        takePhoto: 'Take photo',
        pickPhoto: 'Choose photo',
        permissionDenied: "I couldn't open the camera or gallery. Allow access and try again.",
        guidedHint: "Fit your pet's snout here 🐾",
        // #257: no emoji. Screen readers announced it out loud on the shutter button.
        shutter: 'Capture',
        confirm: {
          guide: 'This one? Can you see the snout clearly?',
          useThis: 'Use this photo',
          retakeCamera: 'Take another',
          retakeLibrary: 'Choose another',
        },
        devGenerate: 'Generate cartoon (dev)',
        devGenerateSet: 'Generate expression set (dev)',
        // #341: the name question, asked AFTER the reveal (see the pt-BR block).
        petName: {
          // No celebration here either (see the pt-BR block): the name question shares the screen
          // with the likeness rating and has to read the same after a negative verdict.
          prompt: 'Tell me one thing: what is your pet called?',
          label: 'Pet name',
          placeholder: "Your pet's name",
          submit: "That's the one",
          skip: 'I will tell you later',
        },
        // #345: step 1 has TWO forms (see the pt-BR block). `nome` is the shared interpolation
        // key across locales because the call site is one.
        generating: {
          step1: 'Let me take a good look at that little face.',
          step1Named: 'Let me take a good look at {{nome}}.',
          steps: [
            'Sketching the snout...',
            'Picking the colors...',
            'Fluffing the whiskers...',
            'Almost there...',
          ],
        },
      },
      generation: {
        error: {
          unauthorizedTitle: 'Update the app to continue',
          unauthorized:
            'Your app needs an update to continue. Download the latest version and try again.',
          rateLimitedTitle: 'Easy on the pencil',
          rateLimited: "I'm drawing way too fast. Wait a little and tap again.",
          quotaAcquisitionTitle: 'I ran out of ink',
          quotaAcquisition: "I drew so much the ink ran out. Come back later and I'll do yours.",
          quotaRegenerationTitle: 'No more drawings for now',
          quotaRegeneration:
            'I already made a few for you. Keep the ones you got and come back for more.',
          quotaSessionTitle: 'Resting my pencil',
          quotaSession:
            "I drew a lot this session. Come back later and I'll pick the pencil up again.",
          tooManyRequestsTitle: 'I need a break',
          tooManyRequests: "I can't draw right now. Come back in a bit and I'll try again.",
          invalidPhoto:
            "Couldn't use that photo. Try another one, ideally with good light and the snout clearly visible.",
          network: 'Looks like the connection hiccuped. Try again in a moment.',
          server: 'I hit a snag on my side. Try again in a moment.',
          job: "Couldn't finish the cartoon this time. Try again?",
          jobPhoto: "I couldn't find the pet in that photo. Send another one and I'll draw it.",
          guard: {
            noPet: "I didn't see any pet in that photo. Send one with them right in the middle.",
            humanSubject: "That's you! I want your pet. Send one with just them and I'll draw it.",
            multiplePets: "There's more than one pet there. Send one with just a single pet.",
            notIdentifiable:
              'I found the pet, but they are hard to see. Get closer, with more light.',
          },
          requestId: 'ID: {{id}} · tap to copy',
          requestIdCopied: 'ID copied',
          backToCapture: 'Back to capture',
          chooseAnother: 'Choose another photo',
        },
      },
      // #116 (LGPD): DRAFT copy, pending Paulo's approval (product/legal). See the PR for
      // the exact list of what needs approval before this leaves the internal test cohort.
      consent: {
        title: 'Before you continue',
        body: "To create your pet's cartoon, we'll store the photo you send and process it with third-party AI services (Google Gemini and Recraft). We only use the photo to generate the drawing. We don't share it with anyone else.",
        retention:
          "We keep the photo for as long as this test runs. If you'd like us to delete it sooner, just reach out to support.",
        policyLink: 'Read the full terms (coming soon)',
        checkboxLabel: "I've read and agree to store my photo and use it under these terms",
        continue: 'Accept and continue',
        // #338: declining is a first-class path. Deliberately neutral copy, no guilt and no
        // warning about what the person "loses" by saying no.
        notNow: 'Not now',
      },
      // Anonymous home (#347, spec-06 §9.6).
      anonHome: {
        greeting: 'Good to see you again! I kept your cartoon right here.',
        // Same welcome without the promise about the file. See the pt-BR block.
        greetingWithoutCartoon: 'Good to see you again!',
        cartoonAlt: 'Your pet as a cartoon',
        share: 'Share',
        save: 'Save',
        another: 'Make another',
        emptyTitle: "I couldn't find the cartoon",
        empty: "It's not on this device anymore. Want to make another?",
        signup: {
          title: 'Want me to look after them with you?',
          body: 'With an account I keep the vaccine record, remind you about doses and call Dr. Pet when a doubt shows up. The cartoon is already yours either way.',
          accept: 'Create account',
          decline: 'Not now',
          link: 'Create account',
        },
        anotherSheet: {
          subject: {
            question: "Let's go! Who is it for?",
            samePet: 'The same pet',
            otherPet: 'Another pet',
          },
          reason: {
            question: 'What would you like me to improve?',
            hint: 'You can skip this if you prefer.',
            continue: "Let's take the photo",
          },
        },
      },
      rating: {
        parece: 'Look just like him?',
        error: {
          tooFast: 'That came in too fast for me to record it. Tap again.',
          generic: "I couldn't record your feedback right now. Tap again.",
          retry: 'Try again',
        },
        legal: 'Nice',
        ruim: 'Bad',
        sticker: { legal: 'Looks just like them!', ruim: "Doesn't look right" },
        enviar: 'Submit',
        enviado: 'Thanks for the feedback! 🙌',
        tag: {
          'cor-errada': 'Wrong color',
          'focinho-diferente': 'Different snout',
          'raca-errada': 'Wrong breed',
          uncanny: 'Uncanny',
          feio: 'Ugly',
        },
        expression: {
          heroi: 'Hero',
          feliz: 'Happy',
          soninho: 'Sleepy',
          celebracao: 'Celebration',
          atento: 'Alert',
        },
        set: {
          title: 'Do they all look like the same pet?',
          sim: 'Yes',
          nao: 'No',
          enviado: 'Thanks for the set feedback! 🙌',
        },
      },
      reveal: {
        title: 'Ta-da! ✨',
        subtitle: "Here's {{name}} as a cartoon",
        loadError: "Sorry! I couldn't load the cartoon. Want to try again?",
        retry: 'Try again',
        retakePhoto: 'Retake photo',
        share: 'Share',
        sharing: 'Preparing...',
        shareDialogTitle: "Share your pet's cartoon",
        shareUnavailable: 'Sharing is not available on this device.',
        shareError: "I couldn't share the cartoon. Try again.",
        save: 'Save',
        saveSuccess: 'Saved to your gallery! 🐾',
        saveError: "I couldn't save the cartoon. Try again.",
        savePermissionDenied:
          'I need your permission to save to the gallery. You can allow it in Settings, or share the cartoon right now.',
        shareInstead: 'Share it now',
        watermark: 'made with 🐾 Nino',
        format: {
          stories: 'Stories',
          feed: 'Feed',
        },
        sharePanel: {
          title: 'Choose a format',
        },
        savePanel: {
          title: 'Save in which format?',
        },
        // #386: ver o comentário no `pt`. "Plan" tinha o mesmo problema em inglês, e pior: em
        // app store inglesa, "plan" é literalmente o vocabulário de assinatura.
        planCta: 'See what I can do for {{name}}',
        guidedRetry: {
          ownership: "That one didn't turn out well, my bad! Can I try again?",
          hint: {
            snout: 'Send one up close to the snout, so I can get the details right.',
            light: 'Send one in daylight, with no shadow on top, so the color comes out right.',
            body: 'Send a full body one, from the side, so I catch how they carry themselves.',
            face: 'Send one from the front, eyes clearly visible and nothing covering the face.',
            default: 'Send one from the front, with good light and the snout clearly visible.',
          },
          accept: 'Take another photo',
          decline: 'Leave it as is',
          declined: "All good, this one stays as it is. I'm here if you want to try later.",
        },
      },
      plan: {
        title: "{{name}}'s care plan",
        intro: "I built {{name}}'s plan from what you told me. We'll follow your pace.",
        sectionTitle: 'What I do from here on',
        cta: 'Continue',
        item: {
          routine: {
            title: 'Care routine',
            body: "{{name}}'s vaccine, medication, and weight records always at hand.",
          },
          dose: {
            title: 'Dose reminder',
            body: "A nudge right on time for {{name}}'s next vaccine or medication.",
          },
          weight: {
            title: 'Weight tracking',
            body: "Log the weight and watch {{name}}'s progress over time.",
          },
          drPet: {
            title: 'Dr. Pet on call',
            body: "Ask Dr. Pet's AI about {{name}}, grounded in their own history.",
          },
        },
      },
      paywall: {
        title: 'Unlock everything for {{name}}',
        subtitle:
          'HD with no watermark, the full expression set, and a higher daily Dr. Pet limit.',
        benefit: {
          hd: 'HD, no watermark',
          fullSet: 'Full set (6 images) + gallery',
          drPet: 'Higher daily Dr. Pet limit',
          perPet: 'Own cartoon for a 2nd pet',
          costumes: 'Seasonal costumes',
        },
        previewCaption: 'Everyday life with your pet, inside the app.',
        monthly: { label: 'Monthly', price: 'R$19.90/mo' },
        annual: { label: 'Annual', price: 'R$119.90/yr', hint: '≈R$10/mo · save ~50%' },
        subscribePlan: 'Subscribe {{plan}}',
        comingSoon: 'Coming soon',
        comingSoonNote: "I'm still setting up the subscription.",
        unavailable: 'Unavailable',
        purchaseError: "The subscription didn't work. Try again.",
        restore: 'Restore purchases',
        restoring: 'Restoring...',
        restoreError: "I couldn't restore purchases. Try again.",
        termsLink: 'Terms & privacy',
        dismiss: 'Not now',
        cancelNote: 'Auto-renews. Cancel anytime in your store settings (App Store/Play Store).',
      },
      drPet: {
        fallbackTitle: 'Dr. Pet',
        subtitle: '{{name}} in a lab coat 🩺',
        status: { online: 'Online', offline: 'No connection' },
        empty: "Hi! I'm {{persona}}. Ask about {{name}}'s health. I use the history here.",
        inputPlaceholder: 'Ask {{persona}}...',
        offlinePlaceholder: 'No connection. Your questions wait right here.',
        send: 'Send',
        sending: 'Sending...',
        failed: "Couldn't reply right now. Ask again?",
        loadError: "I couldn't load the conversation. Try again.",
        stuck: 'This is taking longer than expected. Ask again shortly.',
        thinking: ['Reading the history...', 'Checking the records...', 'Almost there...'],
        quickQuestions: {
          dog: {
            food: 'Can he eat banana?',
            deworming: 'Time to deworm?',
            weight: 'Ideal weight?',
          },
          cat: {
            food: 'Can she eat tuna?',
            hairball: 'Is a hairball normal?',
            weight: 'Ideal weight?',
          },
        },
        quota: {
          warningFree: '1 conversation left today',
          warningPro: "{{persona}} is close to today's limit",
          free: {
            body: "Today's conversations are over. They come back tomorrow, or the full plan keeps {{persona}} always on.",
            cta: 'See the full plan',
          },
          pro: {
            body: 'That was a lot of talking today! {{persona}} is back early tomorrow 🩺',
            handoff:
              "If it's urgent, see a vet now. In an emergency, don't wait for the app either.",
          },
        },
        error: {
          rateLimit: 'Wait {{seconds}}s and send again.',
          dailyQuota: "Today's conversations reached the limit. Come back tomorrow.",
          globalQuota: 'Many people are using Dr. Pet. Try again shortly.',
          killSwitch: 'Dr. Pet is under maintenance. Try again shortly.',
          generic: "I couldn't answer. Try again.",
        },
      },
      petProfile: {
        title: 'Pet profile',
        formTitle: 'Pet details',
        subtitle: "Your companion's document, always at hand.",
        emptyTitle: "Your pet's document lives here",
        empty: "Add your pet and I'll keep name, age, size and the whole record right here.",
        create: 'Create profile',
        edit: 'Edit profile',
        pro: {
          title: 'Nino Pro',
          invite: 'HD with no watermark, the full expression set, and more Dr. Pet conversations.',
          active: 'Subscription active.',
        },
        error: "I couldn't load or save the profile. Try again.",
        name: 'Name',
        namePlaceholder: "Pet's name",
        species: { label: 'Species', dog: 'Dog', cat: 'Cat' },
        size: {
          label: 'Size',
          small: 'Small',
          medium: 'Medium',
          large: 'Large',
          referenceCta: 'What does each size mean?',
          referenceGlyph: '?',
          referenceTitle: 'Size by weight',
          referenceRange: '{{minKg}} to {{maxKg}} kg',
          referenceDisclaimer:
            'A rough range for a sanity check ({{version}}), not a diagnosis, and it does not account for breed or body condition. When in doubt, talk to your vet.',
        },
        breed: 'Breed',
        breedPlaceholder: 'Breed or mixed / unknown',
        unknownBreed: 'Mixed / unknown',
        unknownBreedValue: 'Mixed / unknown',
        baseColor: 'Main color',
        colorPlaceholder: 'E.g. tan, black and white',
        birthdate: 'Birth date',
        birthdatePlaceholder: 'YYYY-MM-DD',
        agePlaceholder: 'Approximate age in years',
        birthdateUnknown: 'Birth date not provided',
        estimated: 'Approximate date',
        sex: { label: 'Sex', m: 'Male', f: 'Female' },
        neutered: 'Neutered',
        answers: { yes: 'Yes', no: 'No', unknown: 'Unknown' },
        avatarUri: 'Pet avatar',
        avatarFromCartoon:
          'The avatar is the cartoon I drew of your pet. To change it, tap "Make a new cartoon" here in the profile.',
        imageLabel: 'Photo of {{name}}',
        // #404: field validation error, shown in the attention peach token (never destructive).
        validation: {
          name: "Enter the pet's name.",
          breed: 'Breed cannot be longer than 120 characters.',
          baseColor: 'Color cannot be longer than 80 characters.',
          birthdate: 'Enter a valid date (YYYY-MM-DD).',
          approximateAge: 'Enter an age between 0 and 50 years.',
        },
        vaccinations: 'Vaccination wallet',
        medications: 'Medications',
        weights: 'Weight curve',
        diets: 'Feeding',
        medicalHistory: 'Medical history',
        settings: 'Settings',
        shareCards: 'Pet ID and cards',
        idCardLabel: 'PET ID',
        identitySeal: 'made with Nino',
        newCartoon: {
          cta: 'Make a new cartoon',
          question: "Let's draw {{name}} again! What would you like different?",
          hint: 'Tell me if you want. You can also just go ahead.',
          continue: 'Pick the photo',
        },
        stats: {
          age: 'age',
          weight: 'weight',
          size: 'size',
          ageValue_one: '{{count}} year',
          ageValue_other: '{{count}} years',
          weightValue: '{{weight}} kg',
        },
      },
      health: {
        title: 'Health',
        // `subtitle` dropped with spec-12 §4; `status.*` is the semantic status line of spec-12 §3.
        status: {
          vaccinations: {
            upToDate_one: '{{count}} vaccine · up to date',
            upToDate_other: '{{count}} vaccines · up to date',
            dueToday: '{{name}} is due today',
            dueSoon_one: '{{name}} is due in {{count}} day',
            dueSoon_other: '{{name}} is due in {{count}} days',
            overdue: '{{name}} is past due',
            empty: 'Log the first vaccine',
          },
          medications: {
            waiting: 'The {{time}} dose is waiting',
            next_one: '{{count}} active · next at {{time}}',
            next_other: '{{count}} active · next at {{time}}',
            allDone: "Today's doses are confirmed",
            active_one: '{{count}} active treatment',
            active_other: '{{count}} active treatments',
            empty: 'No medication running 🌿',
          },
          weights: {
            latestToday: '{{weight}} kg · today',
            latest_one: '{{weight}} kg · {{count}} day ago',
            latest_other: '{{weight}} kg · {{count}} days ago',
            empty: 'Log the first weight',
          },
          diets: {
            active_one: 'Plan running · {{count}} meal a day',
            active_other: 'Plan running · {{count}} meals a day',
            empty: 'Build the routine for {{name}}',
          },
          medicalHistory: {
            latest: 'Latest record in {{date}}',
            empty: 'Visits and exams in one place',
          },
        },
      },
      dailyDigest: {
        // Mesmo shape do pt (spec-11 §3): saudação por período substitui título/subtítulo.
        greeting: {
          morning: 'Good morning',
          afternoon: 'Good afternoon',
          evening: 'Good evening',
          factLoading: 'Gathering the care for today.',
          factEmpty: 'Nothing written down here yet.',
          factPending_one: '{{count}} care item is waiting today.',
          factPending_other: '{{count}} care items are waiting today.',
          factComplete: {
            firstPerson: 'I am all set for today 🧡',
            thirdPerson: '{{name}} is all set for today 🧡',
          },
          factCompleteAnon: 'Everything is all set here 🧡',
        },
        allDone: {
          title: 'All set for today',
          count_one: '{{count}} care confirmed today',
          count_other: '{{count}} cares confirmed today',
          freeDayTitle: 'A free day, just love 🧡',
          nightTitle: 'All set, see you tomorrow 💤',
        },
        nextCare: {
          caption: 'Next care',
          fact: '{{name}} · {{when}}',
          timeToday: 'today at {{time}}',
          timeTomorrow: 'tomorrow at {{time}}',
          timeInDays_one: 'in {{count}} day, at {{time}}',
          timeInDays_other: 'in {{count}} days, at {{time}}',
          dayToday: 'today',
          dayTomorrow: 'tomorrow',
          dayInDays_one: 'in {{count}} day',
          dayInDays_other: 'in {{count}} days',
        },
        discovery: {
          caption: 'Discovery of the day',
          dog: {
            0: '{{name}} can smell up to 40x better than you. A walk full of scents is like reading the daily paper. 🐾',
            1: 'When {{name}} yawns next to you, it is often caught calm. Dogs pick up our rhythm.',
            2: '{{name}} knows you by scent before seeing you. That scent memory keeps people for years.',
            3: 'A tail wagging left or right means different things. {{name}} talks with the whole body.',
            4: 'Dogs dream like we do. Those twitching paws while {{name}} sleeps might be a run.',
            5: '{{name}} understands around 165 words. Talking to him is vocabulary, not fantasy.',
            6: 'That wet nose helps {{name}} catch scent. It is work equipment, not a cold.',
            7: 'When {{name}} lies against you, he picked the safest place he knows. 🧡',
          },
          cat: {
            0: 'Did you know {{name}} purring calms you too? That frequency lowers stress for both of you. 🧡',
            1: 'Cats sleep up to 16 hours a day. {{name}} is not being lazy, just recharging the affection.',
            2: 'When {{name}} blinks slowly at you, that is trust. You can blink back.',
            3: '{{name}} uses whiskers to measure gaps. That is how he knows what fits before trying.',
            4: 'That head bump from {{name}} marks you as territory of affection. You were officially adopted.',
            5: 'Cats rarely meow at each other. {{name}} grew that meow almost only for you.',
            6: 'The paw pads on {{name}} sweat. It is the only part of the body that does.',
            7: 'When {{name}} kneads your lap, he is repeating a happy kitten gesture. 🐾',
          },
        },
        error: "I couldn't refresh the summary. Try again shortly.",
        emptyTitle: {
          firstPerson: 'Build my care routine',
          thirdPerson: 'Build your care routine',
        },
        emptyBody: {
          firstPerson: 'Add one of my care records. Nino gathers the next ones here.',
          thirdPerson: 'Add a care record from the pet profile. Nino gathers the next ones here.',
        },
        emptyCta: 'Back to profile',
        completeItem: 'Confirm care',
        reminderTitle: {
          firstPerson: 'One daily reminder about me',
          thirdPerson: 'One daily reminder',
        },
        reminderBody: {
          firstPerson: 'At 8 AM, my care arrives without several pings. Turn it off anytime.',
          thirdPerson: 'At 8 AM, without several pings. Turn it off whenever you want.',
        },
        notificationTitle: {
          firstPerson: 'My summary for today is ready',
          thirdPerson: "Today's summary is ready",
        },
        notificationBody: {
          firstPerson: 'When you can, see all my care together in one place.',
          thirdPerson: 'When you can, see every care item together in one place.',
        },
        item: {
          medication: {
            title: { firstPerson: 'My scheduled dose', thirdPerson: 'Scheduled dose' },
            schedule: '{{dosage}} · {{time}}',
            lateChip: 'Waiting since {{time}}',
          },
          immunization: {
            due: 'Due on {{date}}',
            chip: {
              due_soon: 'Due soon',
              overdue: 'Booster waiting',
            },
          },
          weight: {
            title: { firstPerson: 'My weekly weigh-in', thirdPerson: 'Weekly weigh-in' },
            body: {
              firstPerson: 'Log my weight when you can.',
              thirdPerson: 'Log the weight when you can.',
            },
          },
        },
      },
      settings: {
        title: 'Settings',
        subtitle: 'Adjust Nino to your style.',
        petVoice: {
          title: 'Speak as the pet',
          description: 'Reminders and summaries can arrive in first person. Change this anytime.',
          preview: {
            firstPerson: 'Example: “It is time for my care.”',
            thirdPerson: "Example: “It is time for your pet's care.”",
          },
        },
        account: {
          title: 'Account',
          signOut: {
            cta: 'Sign out',
            confirmTitle: 'Sign out?',
            confirmMessage:
              "You can sign back in anytime. Your pet's cartoon saved on this device stays right here.",
            confirmCta: 'Sign out',
          },
        },
      },
      petShare: {
        title: "{{name}}'s cards",
        subtitle: "A piece of {{name}}'s story, ready to share.",
        share: 'Choose format',
        shareDialogTitle: 'Share pet card',
        unavailableTitle: 'Pet portrait missing',
        unavailableBody: 'Create or add a portrait to the profile to make the cards.',
        identity: {
          title: 'Pet ID',
          description: 'Name, profile, and portrait in one card.',
          eyebrow: 'Pet ID',
          birthdate: 'Born: {{date}}',
        },
        birthday: {
          title: 'Birthday card',
          available: 'Today is a celebration! The birthday card is ready.',
          waiting: 'This card appears on the birthday saved in the profile.',
          cardTitle: "It's {{name}}'s birthday!",
          cardBody: 'Another year beside the people who care.',
        },
      },
      ninoEvolution: {
        screenTitle: 'Bond with Nino',
        screenSubtitle: 'A place to celebrate every care moment at your pace.',
        resting: {
          title: 'Nino is right here',
          body: 'Whenever it works, you can keep caring together.',
        },
        happy: {
          title: 'Nino is happy about this care',
          body: 'This care moment brought you closer.',
        },
        celebrating: {
          title: 'A new bond milestone!',
          body: 'Your care made our bond stronger.',
        },
        concerned: {
          title: 'I am keeping an eye on one thing',
          body: 'One care item is waiting. We can sort it out whenever you can.',
        },
        sleeping: {
          title: 'Nino is napping',
          body: 'The night is for resting. We keep going tomorrow.',
        },
        paused: {
          title: 'It is good to see you back',
          body: 'Your bond is still here, at your pace.',
        },
        concern: {
          dose: 'Dose from {{time}} waiting',
          vaccine_one: '{{name}} is due in {{count}} day',
          vaccine_other: '{{name}} is due in {{count}} days',
          vaccineDue: '{{name}} is waiting',
        },
        error: "I couldn't load the bond right now. Try again shortly.",
        journeyTitle: 'Your journey together',
        careCount_one: '{{count}} care moment so far',
        careCount_other: '{{count}} care moments so far',
        milestoneLabel_one: '{{count}} care moment',
        milestoneLabel_other: '{{count}} care moments',
        milestoneReached: 'Reached',
        milestoneNext: 'Next',
        nextMilestone_one: '{{count}} care moment to the next milestone',
        nextMilestone_other: '{{count}} care moments to the next milestone',
        allMilestones: 'You went through every milestone 🧡',
        // #248: mesma correção de plural do pt, para manter as duas chaves com o mesmo shape.
        milestone_one: 'Bond milestone: {{count}} care moment',
        milestone_other: 'Bond milestone: {{count}} care moments',
      },
      vaccinations: {
        title: 'Vaccination wallet',
        formTitle: 'Vaccine record',
        backTitle: 'Health',
        subtitle: "Your pet's vaccines and preventives, with on-device reminders.",
        guide: "I've listed {{name}}'s core vaccines. Mark the ones already received.",
        defaults: {
          dogPolyvalent: 'Core combination (CDV/CAV/CPV-2)',
          catTrivalent: 'Core feline combination (FPV/FHV-1/FCV)',
          rabies: 'Rabies',
        },
        notRegistered: 'Not registered',
        registeredAt: 'Registered on {{date}}',
        addOther: 'Add another vaccine',
        unknownSpeciesTitle: 'What species is your pet?',
        unknownSpeciesBody: 'Complete the profile so I can build the right core vaccine wallet.',
        completeProfile: 'Complete profile',
        coreInfo: {
          title: 'What does core mean?',
          body: "These vaccines commonly form the species' essential protection. Your veterinarian adjusts the plan to your pet's routine.",
          noDatesTitle: 'No made-up dates',
          noDatesBody: 'A date only appears after a confirmed record.',
          source: 'Reference: WSAVA VGG 2024',
        },
        emptyTitle: 'Brand new wallet',
        emptyBody:
          "I don't know {{name}}'s vaccines yet 💉 Log the first one and I'll keep it all here.",
        emptyCta: 'Add vaccine',
        add: 'Add record',
        edit: 'Edit',
        delete: 'Delete',
        error: "I couldn't load or save the record. Try again.",
        offline: 'You are offline. Showing the latest wallet saved on this device.',
        name: 'Vaccine or preventive',
        product: 'Product / manufacturer',
        administeredAt: 'Administration date',
        nextDueAt: 'Next dose',
        reminderDays: 'Remind days before',
        notes: 'Notes',
        datePlaceholder: 'YYYY-MM-DD',
        optionalDatePlaceholder: 'YYYY-MM-DD (optional)',
        validation: {
          name: 'Enter the vaccine or preventive name.',
          product: "Product can't be longer than 160 characters.",
          administeredAt: 'Pick a valid date.',
          nextDueAt: 'Pick a valid date.',
          reminderDaysBefore: 'Choose between 0 and 90 days.',
          notes: "Notes can't be longer than 1000 characters.",
        },
        reminderTitle: {
          firstPerson: 'My care is coming up',
          thirdPerson: 'Pet care coming up',
        },
        reminderBody: {
          firstPerson: 'My {{name}} dose is coming up. Check here when you can.',
          thirdPerson: '{{name}} is close to the next dose.',
        },
        kind: { vaccine: 'Vaccine', dewormer: 'Dewormer', flea_tick: 'Flea & tick' },
        status: { up_to_date: 'Up to date', due_soon: 'Due soon', overdue: 'Overdue' },
      },
      permissionWarmUp: {
        camera: {
          title: 'Time to photograph your pet!',
          body: 'I need the camera to create their cartoon. You can do this later.',
        },
        photoLibrary: {
          title: 'Choose a photo',
          body: "I need access to your photos to create your pet's cartoon. Just this one, nothing else.",
        },
        notifications: {
          title: 'Want some help with timing?',
          body: 'I can remind you about doses on this device. You choose and can turn it off anytime.',
        },
      },
      medications: {
        title: 'Medication schedule',
        formTitle: 'Treatment',
        subtitle: 'Organize doses and confirm each care moment.',
        today: "Today's doses",
        previousDay: 'Previous',
        nextDay: 'Next',
        treatments: 'Treatments',
        viewAgenda: 'View schedule',
        noDosesTodayTitle: 'Nothing on the agenda today',
        noDosesTodayBody: 'A free day for cuddles 🧡',
        emptyTitle: 'No medication around here',
        emptyBody:
          "Hope it stays that way! 🌿 If you ever need one, I'll remind you of every dose.",
        add: 'Add medication',
        edit: 'Edit',
        delete: 'Delete',
        error: "I couldn't update the schedule. Try again shortly.",
        name: 'Medication name',
        dosage: 'Dose',
        times: 'Times',
        timeRowLabel: 'Time {{position}}',
        addTime: 'Add time',
        removeTime: 'Remove time',
        startsAt: 'Start',
        endsAt: 'End',
        datePlaceholder: 'YYYY-MM-DD',
        optionalDate: 'YYYY-MM-DD (optional)',
        instructions: 'Instructions',
        given: 'Given ✓',
        missed: 'Not today',
        validation: {
          name: 'Enter the medication name.',
          dosage: 'Enter the dosage.',
          times: 'Add 1 to 8 times, no repeats.',
          startsAt: 'Pick a valid start date.',
          endsAt: "End can't be before the start date.",
          instructions: "Instructions can't be longer than 500 characters.",
        },
        reminderTitle: {
          firstPerson: 'Time for my care',
          thirdPerson: 'Care time',
        },
        reminderBody: {
          firstPerson: 'It is time for my {{name}} · {{dosage}}. Confirm here when you can.',
          thirdPerson: '{{name}} · {{dosage}}. Confirm here when you can.',
        },
        reminderGenericBody: {
          firstPerson: 'I have a care task scheduled. Confirm here when you can.',
          thirdPerson: 'A care task is scheduled. Confirm here when you can.',
        },
        treatmentCompleted: 'Treatment completed',
        enableReminders: 'Enable reminders',
        status: {
          pending: 'Waiting for confirmation',
          given: 'Care confirmed',
          missed: "That's okay. We'll continue next time",
        },
      },
      weights: {
        title: 'Weight curve',
        formTitle: 'Weight entry',
        subtitle: 'Track changes and bring the history to appointments.',
        emptyTitle: 'How much does {{name}} weigh?',
        emptyBody: "Log it now and then, and I'll draw the curve so you can follow along.",
        add: 'Log weight',
        edit: 'Edit entry',
        delete: 'Delete',
        error: "I couldn't load or save the weight. Try again.",
        weightKg: 'Weight in kg',
        weightPlaceholder: 'E.g. 12.5',
        measuredAt: 'Measurement date',
        notes: 'Notes (optional)',
        validation: {
          weightKg: 'Enter a valid weight, up to 200 kg.',
          measuredAt: 'Pick a valid date.',
          notes: "Notes can't be longer than 500 characters.",
        },
        size: { label: 'Reference size', small: 'Small', medium: 'Medium', large: 'Large' },
        curve: 'Progress',
        // #248 (sweep): same broken plural pattern as the bond card.
        chartLabel_one: 'Curve with {{count}} weight entry',
        chartLabel_other: 'Curve with {{count}} weight entries',
        pointLabel: '{{weight}} kg on {{date}}',
        benchmarkTitle: 'Simple reference',
        setProfileSize: 'Set size in profile',
        benchmarkRange: 'Visual range for species and size: {{minKg}} to {{maxKg}} kg.',
        insideRange: 'The latest entry is within this visual reference.',
        outsideRange:
          'The latest entry is outside the visual reference. Talk to your veterinarian.',
        benchmarkDisclaimer:
          'Internal general reference ({{version}}). It does not replace veterinary assessment or account for breed and body condition.',
        trend: {
          insufficient_data: 'Log at least two weights to see a trend.',
          stable: 'Weight is stable between the latest two entries.',
          gaining: 'Weight has been rising. Track it with your veterinarian.',
          losing: 'Weight has been falling. Track it with your veterinarian.',
        },
        entrySummary: '{{weight}} kg · {{date}}',
      },
      diets: {
        title: 'Feeding plan',
        formTitle: 'Meal plan',
        subtitle:
          'Record the routine provided by you or your veterinarian, without automatic calculation.',
        emptyTitle: 'How does {{name}} eat?',
        emptyBody:
          "Tell me the feeding routine. I'll help keep the rhythm without auto-calculation, your way.",
        emptyCta: 'Build plan',
        add: 'Add plan',
        edit: 'Edit',
        delete: 'Delete',
        error: "I couldn't load or save the plan. Try again.",
        foodName: 'Food',
        foodPlaceholder: 'E.g. regular food',
        portion: 'Portion per meal',
        portionPlaceholder: 'E.g. 80',
        units: { g: 'g', ml: 'ml', unit: 'unit' },
        times: 'Meal times',
        mealTime: 'Time {{index}}',
        addTime: 'Add time',
        removeTime: 'Remove time {{index}}',
        notes: 'Notes (optional)',
        // #404: field validation error, shown in the attention peach token (never destructive).
        validation: {
          foodName: 'Enter the food name.',
          portionAmount: 'Enter a valid portion.',
          times: "Times can't repeat.",
          notes: "Notes can't be longer than 1000 characters.",
        },
        reminders: 'Local reminders on this device',
        reminderTitle: {
          firstPerson: 'Time for my meal',
          thirdPerson: 'Feeding time',
        },
        reminderBody: {
          firstPerson:
            'My {{food}} portion is {{amount}} {{unit}}. Prepare it for me when you can.',
          thirdPerson: '{{food}} · {{amount}} {{unit}}. This is the portion you recorded.',
        },
        perMeal: '{{amount}} {{unit}} per meal',
        perDay: '{{amount}} {{unit}} per day across {{meals}} meals',
        disclaimer: 'Manual record. It does not replace veterinary or manufacturer guidance.',
      },
      petHealthExport: {
        title: 'Share health record',
        subtitle: "Create a temporary link to share your pet's health summary.",
        generate: 'Create link and QR',
        sharePdf: 'Share PDF',
        shareTitle: 'Pet health record',
        renew: 'Create new link',
        revoke: 'Revoke this link',
        expires: 'Available until {{date}}',
        error: "I couldn't create or revoke the link. Try again.",
      },
      medicalHistory: {
        title: 'Medical history',
        formTitle: 'Medical record',
        subtitle: "Your pet's exams, prescriptions and important notes in one place.",
        emptyTitle: 'All in one place',
        emptyBody: "{{name}}'s visits, exams and prescriptions are kept here, always at hand.",
        add: 'Add record',
        edit: 'Edit',
        delete: 'Delete',
        error: "I couldn't load or save the medical history. Try again.",
        recordTitle: 'Title',
        occurredAt: 'Date',
        datePlaceholder: 'YYYY-MM-DD',
        notes: 'Notes (optional)',
        validation: {
          title: 'Enter a title for the record.',
          occurredAt: 'Pick a valid date.',
          notes: "Notes can't be longer than 2000 characters.",
        },
        addPhoto: 'Attach photo',
        changePhoto: 'Change photo',
        addFile: 'Attach photo or PDF',
        photoError: "I couldn't load the photo. Check access and try again.",
        attachmentCount_one: '{{count}} attachment',
        attachmentCount_other: '{{count}} attachments',
        proTitle: 'Their health story, always at hand',
        proBenefit:
          'With Nino Pro, organize exams, prescriptions, photos and notes for vet visits.',
        proCta: 'Discover Nino Pro',
        type: { exam: 'Exam', prescription: 'Prescription', other: 'Other' },
      },
      ninoInterview: {
        fallbackName: 'your pet',
        skip: 'Skip for now',
        // System text (the step trail's accessibility label), not Nino speaking.
        trail: { label: 'Conversation progress' },
        // #341: the second chance to name the pet (see the pt-BR block). Never phrased as a
        // pending item the tutor owes: skipping was a right, not a debt.
        name: {
          question: 'Now tell me: what is your pet called?',
          label: 'Pet name',
          placeholder: "Your pet's name",
          submit: "That's the one",
        },
        identity: {
          confirm: 'I noticed a few things about {{name}} while drawing. Did I get it right?',
          hint: 'Got one wrong? Just tap it and I drop it.',
          cta: "That's right",
          ask: "I couldn't get a good look at {{name}}. Is it a dog or a cat?",
          species: { dog: "It's a dog", cat: "It's a cat" },
          coat: { short: 'short coat', medium: 'medium coat', long: 'long coat' },
        },
        // Same content law as the pt list above: NEVER a clinical claim. Cultural, historical or
        // behavioural trivia only; anything health related is Dr. Pet's territory, with the CFMV
        // disclaimer. Never generated by AI at runtime. Starter list; full curation pending.
        curiosities: {
          srdDog: 'The caramel-coated mutt is practically the unofficial dog of Brazil 🇧🇷',
          srdCat:
            'Mixed-breed cats are the most common in Brazil, and each one comes with a pattern that never repeats.',
          shihTzu: 'Shih tzu means "little lion dog" in Chinese.',
          poodle:
            "The poodle's classic clip was born in France, so the dog could swim more freely on water hunts.",
          yorkshire:
            'The yorkshire came out of the mills in northern England, and only later became a lap dog.',
          pinscher:
            'Pinscher means "biter" in German, a name that fits the personality better than the size.',
          golden:
            'The golden retriever was bred in Scotland precisely to bring back whatever fell in the water.',
          labrador:
            'The labrador came from Newfoundland, Canada, where it helped fishermen haul in nets.',
          pug: 'Pugs were companions to Chinese emperors, and some had guards of their own.',
          siames: 'In Siam, now Thailand, the siamese cat lived in temples and palaces.',
          persa:
            'The persian cat reached Europe in the 17th century, brought from Persia by travellers.',
          maineCoon: 'The maine coon is the official state cat of Maine, in the United States.',
        },
        age: {
          question: 'Roughly how old is {{name}}?',
          options: {
            // Same as the pt block: the bands touch on purpose, so a 3-and-a-half-year-old has
            // somewhere to land. The question is 'roughly', so a shared edge beats a hole.
            puppy: { label: 'Little one', hint: 'up to 1 year' },
            young: { label: 'Young', hint: '1 to 4 years' },
            adult: { label: 'Adult', hint: '4 to 8 years' },
            senior: { label: 'Senior', hint: 'over 8 years' },
          },
        },
        weight: {
          question: 'And roughly how much does {{name}} weigh?',
          // #peso-digitado: typing is the preferred path (asked by Paulo, for medication dosing);
          // the band below stays as a shortcut for whoever doesn't know the number offhand.
          inputLabel: 'Weight in kg',
          inputPlaceholder: 'E.g. 8.5',
          inputSubmit: 'Confirm weight',
          orPickBand: "Or, if you don't know the number right now:",
          options: {
            dog: {
              xs: 'Up to 10 kg',
              sm: '10 to 25 kg',
              md: '25 to 45 kg',
              lg: 'Over 45 kg',
            },
            cat: { xs: 'Up to 3 kg', sm: '3 to 5 kg', md: '5 to 7 kg', lg: 'Over 7 kg' },
            // NEUTRAL scale, for when the species was never answered (today's only live path).
            unknown: {
              xs: 'Up to 5 kg',
              sm: '5 to 15 kg',
              md: '15 to 30 kg',
              lg: 'Over 30 kg',
            },
          },
        },
        vaccines: {
          question: "Are {{name}}'s vaccines up to date?",
          options: {
            upToDate: 'They are up to date',
            unsure: "I'm not sure",
            behind: 'One is overdue',
          },
        },
        // Same rule as the pt block: the plan describes only what Nino ACTUALLY DOES today.
        // Schedules, doses and diagnoses are Dr. Pet's territory, under the canonical CFMV
        // disclaimer rendered at the bottom. The `vaccine.schedule.*` block was removed by the
        // #346 adversarial review: it promised an age-derived reminder cadence nothing in the
        // app produces. Reminders only ever come from the `nextDueAt` of a row already saved in
        // the vaccination record, so the copy now conditions the reminder on saving that record.
        plan: {
          intro: "All set! This is {{name}}'s first care plan 🧡",
          cta: "Go to {{name}}'s home",
          vaccine: {
            title: 'Vaccination record',
            action: "Open {{name}}'s record",
            unknown:
              "{{name}}'s vaccination record lives here. Once you add what they have already had, I start reminding you about the next ones.",
            status: {
              upToDate:
                "Good to hear they are up to date! Add {{name}}'s record here and I'll remind you when the next one is close.",
              unsure:
                "No problem at all. {{name}}'s record is here whenever you want to go through it together.",
              behind:
                "Thanks for telling me. We can start with {{name}}'s record whenever you want, at your pace.",
            },
          },
          weight: {
            title: 'Weight',
            unknown: "Whenever you want to tell me the weight, I record {{name}}'s size here.",
            band: 'Weight of {{name}}: {{band}}.',
            dose: 'I saved their size from this range.',
            // #peso-digitado: a typed number is a real measurement, so the copy drops "range"
            // and talks about the curve instead, which is literally what becomes the first entry.
            exact: 'Weight of {{name}}: {{weight}} kg.',
            exactDose:
              "I started {{name}}'s weight curve with this value, and saved their size too.",
          },
          watch: {
            title: 'What to watch',
            unknown: 'The weight curve is a good start. As you tell me more, I adjust.',
            age: {
              puppy: 'Little ones change fast, so the weight curve fills up quickly.',
              steady: 'At this stage the weight curve tends to stay nice and steady.',
              senior: 'At this age the weight curve is what I follow most.',
            },
            species: {
              dog: 'With dogs, weight tends to move along with the walking routine.',
              cat: 'With cats, weight tends to move more slowly, and the curve helps you see it.',
            },
          },
        },
      },
    },
  },
} as const;
