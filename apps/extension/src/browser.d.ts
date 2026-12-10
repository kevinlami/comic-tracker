/**
 * Tipos mínimos das APIs WebExtension (`browser.*`) do Firefox usadas pela
 * extensão — só o necessário, para não depender de um pacote de tipos.
 */
declare namespace browser {
  namespace tabs {
    interface Tab {
      url?: string;
    }
    function query(queryInfo: { active: boolean; currentWindow: boolean }): Promise<Tab[]>;
    function create(createProperties: { url: string }): Promise<Tab>;
  }

  namespace cookies {
    interface Cookie {
      name: string;
      value: string;
    }
    function getAll(details: { url: string }): Promise<Cookie[]>;
  }

  namespace storage {
    namespace local {
      function get(keys: string[]): Promise<Record<string, unknown>>;
      function set(items: Record<string, unknown>): Promise<void>;
    }
  }

  namespace permissions {
    function contains(permissions: { origins: string[] }): Promise<boolean>;
    function request(permissions: { origins: string[] }): Promise<boolean>;
  }

  namespace runtime {
    function openOptionsPage(): Promise<void>;
  }
}
