package com.adeline.picker

import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AccountPickerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AdelineAccountPicker")

    AsyncFunction("choose") Coroutine { clientId: String ->
      val activity = checkNotNull(appContext.currentActivity)
      val manager = CredentialManager.create(activity)
      val option = GetGoogleIdOption.Builder()
        .setServerClientId(clientId)
        .setFilterByAuthorizedAccounts(false)
        .setAutoSelectEnabled(false)
        .build()
      try {
        val response = try {
          manager.getCredential(activity, GetCredentialRequest(listOf(option)))
        } catch (_: NoCredentialException) {
          val signIn = GetSignInWithGoogleOption.Builder(clientId).build()
          manager.getCredential(activity, GetCredentialRequest(listOf(signIn)))
        }
        val credential = response.credential
        check(credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL)
        GoogleIdTokenCredential.createFrom(credential.data).idToken
      } catch (_: GetCredentialCancellationException) {
        null
      }
    }
  }
}
