/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Tests that a special-use Trash folder with a non-ASCII name stays the Trash
 * folder across discoveries on a server without UTF8=ACCEPT.
 */

const { IMAPServer } = ChromeUtils.importESModule(
  "resource://testing-common/mailnews/IMAPServer.sys.mjs"
);

add_task(async function test_nonAsciiSpecialUseTrash() {
  await checkTrashDiscovery();
});

add_task(async function test_mutf7TrashPref() {
  await checkTrashDiscovery("Gel&APY-scht");
});

/**
 * Discovers folders twice, and checks that "Gelöscht" is the Trash folder and
 * that its path is stored as UTF-8.
 *
 * @param {string} [trashPref] - The Trash path preference to start with, if
 *   set, as UTF-8 or as the MUTF-7 path older versions stored.
 */
async function checkTrashDiscovery(trashPref) {
  const server = new IMAPServer();
  server.daemon.createMailbox("Gelöscht", {
    flags: ["\\Trash"],
    subscribed: true,
  });

  const account = MailServices.accounts.createAccount();
  account.addIdentity(MailServices.accounts.createIdentity());
  const incomingServer = MailServices.accounts.createIncomingServer(
    "user",
    "localhost",
    "imap"
  );
  incomingServer.password = "password";
  incomingServer.port = server.port;
  incomingServer.QueryInterface(Ci.nsIImapIncomingServer).allowUTF8Accept =
    false;
  if (trashPref !== undefined) {
    incomingServer.setStringValue("trash_folder_name", trashPref);
  }
  account.incomingServer = incomingServer;

  try {
    for (let discovery = 0; discovery < 2; discovery++) {
      const listener = new PromiseTestUtils.PromiseUrlListener();
      MailServices.imap.discoverAllFolders(
        incomingServer.rootFolder,
        listener,
        null
      );
      await listener.promise;
      const trashFolders = incomingServer.rootFolder.getFoldersWithFlags(
        Ci.nsMsgFolderFlags.Trash
      );
      Assert.deepEqual(
        trashFolders.map(folder => folder.name),
        ["Gelöscht"],
        `"Gelöscht" should be the only Trash folder after discovery ${discovery + 1}`
      );
      Assert.equal(
        incomingServer.getStringValue("trash_folder_name"),
        "Gelöscht",
        `Discovery ${discovery + 1} should store the Trash path as UTF-8`
      );
    }
  } finally {
    incomingServer.closeCachedConnections();
    MailServices.accounts.removeAccount(account, false);
    server.close();
  }
}
