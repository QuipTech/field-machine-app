package com.fieldmachine.delivery

import android.content.Context
import com.fieldmachine.transfer.TransferStorage
import java.io.File

/**
 * Android counterpart of windows/TabletCompatibility/CompatibilityLibrary.cpp.
 * Copies of transferred files stay in app storage: <pairing>/Library/Received and /Sent.
 * Callers run on one worker thread, so two lists never copy at the same time.
 */
object FileLibrary {
  class Entry(val file: File, val direction: String)

  fun list(context: Context, scope: String): List<Entry> {
    saveReceived(context, scope)
    return listOf("received", "sent").flatMap { direction ->
      folder(context, scope, direction).listFiles().orEmpty()
        .filter { it.isFile }
        .map { Entry(it, direction) }
    }
  }

  fun keepSent(context: Context, scope: String, transferId: String) {
    val pending = TransferStorage.pendingTransfer(context, scope, transferId)
    val staged = TransferStorage.stagedFile(context, pending)
    staged.setLastModified(System.currentTimeMillis()) // Listed by send time.
    keepCopy(context, staged, folder(context, scope, "sent"))
  }

  fun file(context: Context, scope: String, direction: String, name: String): File {
    require(name == File(name).name) { "Invalid file name." }
    return contained(context, File(folder(context, scope, direction), name))
  }

  private fun folder(context: Context, scope: String, direction: String): File {
    require(direction == "received" || direction == "sent") { "Invalid direction." }
    val name = if (direction == "sent") "Sent" else "Received"
    val library = File(TransferStorage.portalQueue(context, scope), "Library")
    val folder = contained(context, File(library, name))
    folder.mkdirs()
    return folder
  }

  private fun saveReceived(context: Context, scope: String) {
    val target = folder(context, scope, "received")
    idFolders(DesignStorage.root(context, scope))
      .flatMap { idFolders(it) }
      .forEach { version ->
        version.walkTopDown().filter { it.isFile }.forEach { keepCopy(context, contained(context, it), target) }
      }
  }

  private fun idFolders(parent: File): List<File> =
    parent.listFiles().orEmpty().filter { it.isDirectory && TransferStorage.isTransferId(it.name) }

  /** Never overwrites. A copy keeps its source's write time, which marks it as already saved. */
  private fun keepCopy(context: Context, source: File, folder: File) {
    val extension = if (source.extension.isEmpty()) "" else "." + source.extension
    var target = File(folder, source.name)
    var number = 2
    while (target.exists()) {
      if (target.length() == source.length() && target.lastModified() == source.lastModified()) return
      target = File(folder, source.nameWithoutExtension + " (" + number++ + ")" + extension)
    }
    source.copyTo(contained(context, target))
    target.setLastModified(source.lastModified())
  }

  private fun contained(context: Context, file: File): File =
    TransferStorage.contained(TransferStorage.appRoot(context), file)
}
